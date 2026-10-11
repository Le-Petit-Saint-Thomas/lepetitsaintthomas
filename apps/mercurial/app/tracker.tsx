"use client";

import { FileText, ListFilter, Settings, Warehouse } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Inventory, InventoryPatch, MercurialeRow } from "@/lib/contracts";
import type { PublicGmailConnection } from "@/lib/gmail/public";
import { InventoryController } from "@/lib/ui/inventory-controller";
import { ExportIncomplete, exportInventory } from "@/lib/ui/export-inventory";
import { DocumentsController, type DocumentsResponse } from "@/lib/ui/documents-controller";
import { LatestRows, loadInitialDate } from "@/lib/ui/selection";
import { AppChrome } from "./components/sidebar";
import { DocumentsMercurialView } from "./views/documents-mercurial-view";
import { InventoryMercurialView } from "./views/inventory-view";
import { MercurialeMercurialView } from "./views/mercuriale-mercurial-view";
import { SettingsView } from "./views/settings-view";

type View = "inventaire" | "mercuriale" | "documents" | "parametres";
const tabs = [
  { id: "inventaire" as const, label: "Inventaire", icon: Warehouse },
  { id: "mercuriale" as const, label: "Mercuriale", icon: ListFilter },
  { id: "documents" as const, label: "Documents", icon: FileText },
  { id: "parametres" as const, label: "Paramètres", icon: Settings },
];

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error ?? "Service indisponible. Réessayez.");
  return payload;
}
const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };

export function WorkspaceUnavailable({ error, onRetry }: { error?: string; onRetry: () => void }) {
  return <main className="loading-page loading-error"><h1>Impossible de charger l’espace</h1><p>{error ?? "Les données de l’établissement sont indisponibles."}</p><button className="button primary" type="button" onClick={onRetry}>Réessayer</button></main>;
}

export default function Tracker({ user }: { user: { name: string; email: string; image?: string | null } }) {
  const [view, setView] = useState<View>("inventaire");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [inventories, setInventories] = useState<Inventory[]>([]);
  const [controller, setController] = useState<InventoryController | null>(null);
  const [, setRevisionTick] = useState(0);
  const [mercurialeRows, setMercurialeRows] = useState<MercurialeRow[]>([]);
  const mercurialeLoader = useRef(new LatestRows());
  const [date, setDate] = useState(today);
  const [documentController] = useState(() => new DocumentsController((url) => json<DocumentsResponse>(url, {cache:"no-store"})));
  const { documents, importIssues, pagination } = documentController.result;
  const [connections, setConnections] = useState<PublicGmailConnection[]>([]);
  const [gmailSyncing, setGmailSyncing] = useState<string>();
  const [gmailLoading, setGmailLoading] = useState(false);

  const makeController = (inventory: Inventory) => new InventoryController(inventory, (patch: InventoryPatch) => fetch(`/api/mercurial/inventories/${encodeURIComponent(inventory.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }));
  const loadInventories = async (): Promise<string | null> => {
    const result = await json<{ inventories: Inventory[] }>("/api/mercurial/inventories", { cache: "no-store" });
    setInventories(result.inventories);
    if (result.inventories.length) {
      const chosen = result.inventories[0]!;
      const fresh = await json<Inventory>(`/api/mercurial/inventories/${encodeURIComponent(chosen.id)}`, { cache: "no-store" });
      setController(makeController(fresh));
      setDate(fresh.date);
      return fresh.date;
    }
    return null;
  };
  const loadMercuriale = async (atDate: string) => {
    setMercurialeRows([]);
    if (await mercurialeLoader.current.load(atDate, async (value) => (await json<{ rows: MercurialeRow[] }>(`/api/mercurial/mercuriale?date=${encodeURIComponent(value)}`, { cache: "no-store" })).rows)) {
      setMercurialeRows(mercurialeLoader.current.rows);
    }
  };
  const loadDocuments = () => documentController.refresh();
  const loadConnections = async () => {
    const result = await json<{ connections: PublicGmailConnection[] }>("/api/mailboxes", { cache: "no-store" });
    setConnections(result.connections);
  };
  const load = async () => {
    setLoading(true);
    setLoadError("");
    try { await Promise.all([loadInitialDate(loadInventories, loadMercuriale, date), loadDocuments(), loadConnections()]); }
    catch (error) { setLoadError(error instanceof Error ? error.message : "Chargement impossible."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); const params = new URLSearchParams(window.location.search); if (params.get("view") === "parametres" || params.has("mailbox")) setView("parametres"); if (params.get("mailbox") === "connected") setNotice("Gmail connecté. Les factures arrivent progressivement."); if (params.get("mailbox") === "error") setNotice("La connexion Gmail a échoué."); if (params.has("view") || params.has("mailbox")) window.history.replaceState({}, "", window.location.pathname); }, []);
  useEffect(() => documentController.subscribe(() => setRevisionTick((value) => value + 1)), [documentController]);
  useEffect(() => controller?.subscribe(() => setRevisionTick((value) => value + 1)), [controller]);
  useEffect(() => { if (view !== "documents" || !documents.some((document) => ["queued", "processing"].includes(document.task?.status ?? ""))) return; const interval = window.setInterval(() => { if (!documentController.loading) void loadDocuments().catch(() => undefined); }, 8000); return () => window.clearInterval(interval); }, [view, documents]);

  const selectInventory = async (id: string) => {
    try {
      await controller?.settled();
      const fresh = await json<Inventory>(`/api/mercurial/inventories/${encodeURIComponent(id)}`, { cache: "no-store" });
      setController(makeController(fresh)); setDate(fresh.date);
      await loadMercuriale(fresh.date);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Inventaire indisponible."); }
  };
  const createInventory = async (atDate: string) => {
    try {
      await controller?.settled();
      const fresh = await json<Inventory>("/api/mercurial/inventories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date: atDate }) });
      setController(makeController(fresh)); setInventories((items) => [fresh, ...items]); setDate(fresh.date);
      await loadMercuriale(fresh.date);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Création impossible."); }
  };
  const reapply = async () => {
    if (!controller) return;
    try { const fresh = await json<Inventory>(`/api/mercurial/inventories/${encodeURIComponent(controller.draft.id)}`, { cache: "no-store" }); controller.reapply(fresh); setNotice("Saisies réappliquées sur la version récente."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Rechargement impossible."); }
  };
  const performExport = async () => {
    if (!controller) return;
    try {
      const id = await exportInventory(controller, fetch);
      const link = document.createElement("a"); link.href = `/api/mercurial/exports/${encodeURIComponent(id)}`; link.download = `inventaire-${controller.draft.date}.xlsx`; document.body.append(link); link.click(); link.remove();
      setNotice("Export prêt.");
    } catch (error) {
      if (error instanceof ExportIncomplete) setNotice("Complétez les lignes signalées avant d’exporter.");
      else setNotice(error instanceof Error ? error.message : "Export impossible.");
    }
  };
  const upload = async (file: File) => {
    const form = new FormData(); form.append("files", file);
    await json("/api/mercurial/documents", { method: "POST", body: form });
    await documentController.first("documents");
  };
  const retry = async (id: string) => {
    try { await json(`/api/mercurial/documents/${encodeURIComponent(id)}/retry`, { method: "POST" }); await loadDocuments(); setNotice("Traitement relancé."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Nouvelle tentative impossible."); }
  };
  const reassess = async (id: string) => {
    try {
      const result = await json<{ readyPrices: number }>(`/api/mercurial/documents/${encodeURIComponent(id)}/reassess`, { method: "POST" });
      await loadDocuments(); await loadMercuriale(date);
      setNotice(result.readyPrices ? `${result.readyPrices} prix réévalués dans la mercuriale.` : "Réévaluation terminée. Les motifs restants sont affichés.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Réévaluation impossible."); }
  };
  const syncGmail = async (id?: string) => {
    const targets = id ? connections.filter((connection) => connection.id === id) : connections.filter((connection) => connection.status === "connected");
    if (!targets.length) { setNotice("Connectez d’abord un compte Gmail."); return; }
    setGmailSyncing(id ?? "all");
    try {
      for (const connection of targets.filter(() => !connections.some(c => c.scheduleManaged))) await json(`/api/mailboxes/${encodeURIComponent(connection.id)}/sync`, { method: "POST" });
      await Promise.all([loadConnections(), loadDocuments(), loadMercuriale(date)]);
      setNotice(connections.some(c => c.scheduleManaged) ? "État actualisé. Les documents en attente seront analysés lors du traitement quotidien." : "Synchronisation lancée. Les nouveaux documents apparaîtront progressivement.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Synchronisation impossible."); }
    finally { setGmailSyncing(undefined); }
  };
  const disconnectGmail = async (connection: PublicGmailConnection) => {
    if (!window.confirm(`Déconnecter ${connection.emailAddress} ?`)) return;
    setGmailLoading(true);
    try { await json(`/api/mailboxes/${encodeURIComponent(connection.id)}`, { method: "DELETE" }); await loadConnections(); setNotice("Compte Gmail déconnecté."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Déconnexion impossible."); }
    finally { setGmailLoading(false); }
  };
  if (loading) return <main className="loading-page">Chargement de l’espace…</main>;
  if (loadError) return <WorkspaceUnavailable error={loadError} onRetry={() => void load()} />;
  const current = tabs.find((tab) => tab.id === view)!;
  return <AppChrome current={view} items={tabs} onSelect={setView} page={current.label} pages={["Suivi"]} user={user}>
    {notice ? <div className="mercurial-notice" role="status">{notice}<button aria-label="Fermer le message" type="button" onClick={() => setNotice("")}>×</button></div> : null}
    {view === "inventaire" ? controller ? <InventoryMercurialView controller={controller} inventories={inventories} mercurialeRows={mercurialeRows} onCreate={createInventory} onSelect={selectInventory} onExport={performExport} onReapply={reapply} /> : <section className="mercurial-page"><h1>Inventaire</h1><p>Créez votre premier inventaire pour commencer à compter.</p><form onSubmit={(event) => { event.preventDefault(); void createInventory(date); }}><label htmlFor="first-inventory-date">Date de l’inventaire</label><input id="first-inventory-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /><button className="button primary" type="submit">Créer l’inventaire</button></form></section> : null}
    {view === "mercuriale" ? <MercurialeMercurialView key={date} rows={mercurialeRows} date={date} onDateChange={(value) => { setDate(value); void loadMercuriale(value).catch((error) => setNotice(error instanceof Error ? error.message : "Prix indisponibles.")); }} loadHistory={async (variantKey) => (await json<{ rows: MercurialeRow[] }>(`/api/mercurial/mercuriale/history?variantKey=${encodeURIComponent(variantKey)}&date=${encodeURIComponent(date)}`)).rows} /> : null}
    {view === "documents" ? <DocumentsMercurialView scheduledImports={connections.some(c => c.scheduleManaged)} documents={documents} importIssues={importIssues} pagination={pagination} busy={documentController.loading} error={documentController.error}
      onRefresh={() => void loadDocuments().catch(() => undefined)} onReset={() => void documentController.reset().catch(() => undefined)}
      documentNavigation={{canPrevious:documentController.canPrevious("documents"),onNext:()=>void documentController.next("documents").catch(()=>undefined),onPrevious:()=>void documentController.previous("documents").catch(()=>undefined),onFirst:()=>void documentController.first("documents").catch(()=>undefined)}}
      issueNavigation={{canPrevious:documentController.canPrevious("issues"),onNext:()=>void documentController.next("issues").catch(()=>undefined),onPrevious:()=>void documentController.previous("issues").catch(()=>undefined),onFirst:()=>void documentController.first("issues").catch(()=>undefined)}}
      onUpload={upload} onRetry={retry} onReassess={reassess} /> : null}
    {view === "parametres" ? <SettingsView user={user} gmailConnections={connections} gmailSyncing={gmailSyncing} gmailLoading={gmailLoading} onRefreshGmail={() => void syncGmail()} onRefreshOneGmail={(id) => void syncGmail(id)} onDisconnectGmail={(connection) => void disconnectGmail(connection)} /> : null}
  </AppChrome>;
}
