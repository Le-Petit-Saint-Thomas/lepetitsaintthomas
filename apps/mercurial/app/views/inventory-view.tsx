"use client";

import Decimal from "decimal.js";
import { useEffect, useState } from "react";
import type { Inventory, InventoryLine, MercurialeRow, Unit } from "@/lib/contracts";
import { InventoryController, normalizeDecimalInput } from "@/lib/ui/inventory-controller";

type Props = {
  controller: InventoryController;
  inventories: Inventory[];
  mercurialeRows: MercurialeRow[];
  blockedLineIds?: string[];
  onCreate: (date: string) => Promise<void>;
  onSelect: (id: string) => Promise<void>;
  onExport: () => Promise<void>;
  onReapply: () => Promise<void>;
};

export function lineReasons(line: InventoryLine): string[] {
  if (line.quantity === null) return ["Quantité non comptée"];
  if (new Decimal(line.quantity).isZero()) return [];
  const reasons: string[] = [];
  if (!line.description.trim()) reasons.push("Désignation manquante");
  if (!line.unit) reasons.push("Unité manquante");
  if (line.unitPrice === null) reasons.push("Prix manquant");
  return reasons;
}

export function filterInventoryLines(lines: InventoryLine[], filter: "all" | "count" | "complete", blockedLineIds: string[]): InventoryLine[] {
  return lines.filter((line) => filter === "all" || (filter === "count" ? line.quantity === null : lineReasons(line).length > 0 || blockedLineIds.includes(line.id)));
}

function DecimalField({ value, label, cellKey, controller, disabled, onSave }: { value: string | null; label: string; cellKey: string; controller: InventoryController; disabled: boolean; onSave: (value: string | null) => void }) {
  const [text, setText] = useState(controller.cellDraft(cellKey) ?? value?.replace(".", ",") ?? "");
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { const draft = controller.cellDraft(cellKey); if (draft === undefined) { setText(value?.replace(".", ",") ?? ""); setInvalid(false); } }, [value, cellKey, controller]);
  return <><input id={cellKey} className="mercurial-cell-input mercurial-number" inputMode="decimal" aria-label={label} aria-invalid={invalid} aria-describedby={invalid ? `${cellKey}-error` : undefined} disabled={disabled}
    value={text} onChange={(event) => { setText(event.target.value); controller.setCellDraft(cellKey, event.target.value); setInvalid(false); }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
    onBlur={() => { const normalized = normalizeDecimalInput(text); if (normalized === undefined) { setInvalid(true); return; } setInvalid(false); if (normalized !== value) onSave(normalized); controller.setCellDraft(cellKey, null); }} />{invalid ? <small className="mercurial-reason" id={`${cellKey}-error`}>Saisissez un nombre positif avec 8 décimales maximum.</small> : null}</>;
}

function TextField({ value, label, cellKey, controller, disabled, onSave }: { value: string | null; label: string; cellKey: string; controller: InventoryController; disabled: boolean; onSave: (value: string) => void }) {
  const [text, setText] = useState(controller.cellDraft(cellKey) ?? value ?? "");
  useEffect(() => { if (controller.cellDraft(cellKey) === undefined) setText(value ?? ""); }, [value, cellKey, controller]);
  return <input id={cellKey} className="mercurial-cell-input" aria-label={label} disabled={disabled} value={text} onChange={(event) => { setText(event.target.value); controller.setCellDraft(cellKey, event.target.value); }}
    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
    onBlur={() => { if (text !== (value ?? "")) onSave(text); controller.setCellDraft(cellKey, null); }} />;
}

function valueOf(line: InventoryLine): string {
  if (line.quantity !== null && new Decimal(line.quantity).isZero()) return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(0);
  if (line.quantity === null || line.unitPrice === null) return "—";
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(new Decimal(line.quantity).mul(line.unitPrice).toDecimalPlaces(2).toNumber());
}

export function InventoryMercurialView({ controller, inventories, mercurialeRows, blockedLineIds = [], onCreate, onSelect, onExport, onReapply }: Props) {
  const [filter, setFilter] = useState<"all" | "count" | "complete">("all");
  const [date, setDate] = useState(controller.draft.date);
  const [creating, setCreating] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addSource, setAddSource] = useState(false);
  const [sourceSearch, setSourceSearch] = useState("");
  useEffect(() => { if (blockedLineIds.length) setFilter("complete"); }, [blockedLineIds]);
  useEffect(() => {
    if (!blockedLineIds.length) return;
    const target = document.getElementById(`inventory-line-${blockedLineIds[0]}`);
    target?.scrollIntoView({ block: "center" });
    target?.querySelector<HTMLElement>("input,select,button")?.focus();
  }, [blockedLineIds, filter]);
  const lines = filterInventoryLines(controller.draft.lines, filter, blockedLineIds);
  const total = controller.draft.lines.reduce((sum, line) => line.quantity !== null && line.unitPrice !== null ? sum.plus(new Decimal(line.quantity).mul(line.unitPrice).toDecimalPlaces(2)) : sum, new Decimal(0));
  const uncounted = controller.draft.lines.filter((line) => line.quantity === null).length;
  const incomplete = controller.draft.lines.filter((line) => lineReasons(line).length > 0).length;
  const selectable = mercurialeRows.filter((row) => `${row.description} ${row.supplierName} ${row.supplierReference ?? ""}`.toLocaleLowerCase("fr-FR").includes(sourceSearch.toLocaleLowerCase("fr-FR")));
  const focusDraft = () => { const key = controller.firstCellDraftKey; if (key) document.getElementById(key)?.focus(); return !!key; };
  return <section className="mercurial-page" aria-labelledby="inventory-title">
    <div className="mercurial-heading"><div><p className="mercurial-eyebrow">Votre stock au jour choisi</p><h1 id="inventory-title">Inventaire</h1><p className="muted">Comptez, corrigez et exportez depuis ce tableau.</p></div>
      <button className="button primary" type="button" disabled={controller.status === "error" || controller.status === "conflict"} onClick={() => { if (!focusDraft()) void onExport(); }}>Exporter</button></div>
    <div className="mercurial-toolbar">
      <label>Inventaire <select value={controller.draft.id} onChange={(event) => { if (focusDraft()) event.currentTarget.value = controller.draft.id; else void onSelect(event.target.value); }}>{inventories.map((item) => <option key={item.id} value={item.id}>{item.date}</option>)}</select></label>
      <form onSubmit={(event) => { event.preventDefault(); if (focusDraft()) return; setCreating(true); void onCreate(date).finally(() => setCreating(false)); }}><label htmlFor="new-inventory-date">Nouvel inventaire au</label><input id="new-inventory-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /><button className="button outline" disabled={creating} type="submit">Créer</button></form>
      <span className="mercurial-save-status" role="status" aria-live="polite">{controller.hasCellDrafts ? "Saisie en cours : validez ou corrigez avant de continuer" : controller.status === "saving" ? "Enregistrement…" : controller.status === "saved" ? "Enregistré" : controller.status === "conflict" ? "Modifications non enregistrées : autre onglet modifié" : "Modifications non enregistrées"}</span>
    </div>
    {controller.status === "conflict" ? <div className="mercurial-alert" role="alert"><p>Un autre onglet a changé cet inventaire. Vos saisies restent visibles.</p><button className="button outline" onClick={() => void onReapply()} type="button">Recharger et réappliquer mes saisies</button></div> : null}
    {controller.status === "error" ? <div className="mercurial-alert" role="alert"><p>{controller.error ?? "Enregistrement impossible."} Vos saisies restent visibles.</p><button className="button outline" onClick={() => controller.retry()} type="button">Réessayer</button></div> : null}
    <div className="mercurial-filter-row" role="group" aria-label="Filtrer les lignes"><button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Toutes ({controller.draft.lines.length})</button><button type="button" aria-pressed={filter === "count"} onClick={() => setFilter("count")}>À compter ({uncounted})</button><button type="button" aria-pressed={filter === "complete"} onClick={() => setFilter("complete")}>À compléter ({incomplete})</button></div>
    <div className="mercurial-table-scroll"><table className="mercurial-table"><thead><tr><th scope="col">Produit</th><th scope="col">Fournisseur</th><th scope="col">Référence</th><th scope="col">Unité</th><th scope="col">Quantité</th><th scope="col">Prix HT</th><th scope="col">Valeur HT</th><th scope="col"><span className="sr-only">Retirer</span></th></tr></thead><tbody>
      {lines.map((line) => {
        const pending = line.id.startsWith("local-");
        return <tr id={`inventory-line-${line.id}`} key={line.id} className={blockedLineIds.includes(line.id) ? "mercurial-blocked" : undefined}>
          <td><TextField cellKey={`${line.id}:description`} controller={controller} disabled={pending} label={`Produit ${line.description || line.id}`} value={line.description} onSave={(description) => controller.update(line.id, { description })} />{pending ? <small className="mercurial-reason">Ajout en cours…</small> : lineReasons(line).length || blockedLineIds.includes(line.id) ? <small className="mercurial-reason">{lineReasons(line).join(" · ") || "À compléter avant export"}</small> : null}</td>
          <td><TextField cellKey={`${line.id}:supplierName`} controller={controller} disabled={pending} label={`Fournisseur de ${line.description}`} value={line.supplierName} onSave={(supplierName) => controller.update(line.id, { supplierName })} /></td>
          <td><TextField cellKey={`${line.id}:supplierReference`} controller={controller} disabled={pending} label={`Référence de ${line.description}`} value={line.supplierReference} onSave={(supplierReference) => controller.update(line.id, { supplierReference })} /></td>
          <td><select aria-label={`Unité de ${line.description}`} disabled={pending} value={line.unit ?? ""} onChange={(event) => controller.update(line.id, { unit: event.target.value ? event.target.value as Unit : null })}><option value="">—</option><option value="kg">kg</option><option value="L">L</option><option value="piece">pièce</option></select></td>
          <td><DecimalField cellKey={`${line.id}:quantity`} controller={controller} disabled={pending} label={`Quantité de ${line.description}`} value={line.quantity} onSave={(quantity) => controller.update(line.id, { quantity })} /></td>
          <td><DecimalField cellKey={`${line.id}:unitPrice`} controller={controller} disabled={pending} label={`Prix HT de ${line.description}`} value={line.unitPrice} onSave={(unitPrice) => controller.update(line.id, { unitPrice })} /></td>
          <td className="mercurial-value">{valueOf(line)}</td><td><button className="button ghost" disabled={pending} aria-label={`Retirer ${line.description}`} onClick={() => controller.remove(line.id)} type="button">Retirer</button></td>
        </tr>;
      })}
    </tbody><tfoot><tr><th colSpan={6} scope="row">Total stock HT</th><td className="mercurial-value">{new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(total.toDecimalPlaces(2).toNumber())}</td><td /></tr></tfoot></table></div>
    {!lines.length ? <p className="muted">Aucune ligne pour ce filtre.</p> : null}
    <div className="mercurial-actions"><button className="button outline" type="button" onClick={() => { setAddOpen(!addOpen); setAddSource(false); }}>Ajouter un produit</button><button className="button outline" type="button" onClick={() => { setAddSource(!addSource); setAddOpen(false); }}>Ajouter depuis la mercuriale</button></div>
    {addOpen ? <form className="mercurial-add-form" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); const price = normalizeDecimalInput(String(form.get("price") ?? "")); if (price === undefined) return; controller.addManual({ description: String(form.get("description") ?? "").trim(), supplierName: String(form.get("supplier") ?? "") || null, supplierReference: String(form.get("reference") ?? "") || null, unit: String(form.get("unit") || "") as Unit || null, unitPrice: price, quantity: null }); setAddOpen(false); }}><label>Produit<input name="description" required /></label><label>Fournisseur<input name="supplier" /></label><label>Référence<input name="reference" /></label><label>Unité<select name="unit"><option value="">—</option><option value="kg">kg</option><option value="L">L</option><option value="piece">pièce</option></select></label><label>Prix HT<input name="price" inputMode="decimal" /></label><button className="button primary" type="submit">Ajouter</button></form> : null}
    {addSource ? <div className="mercurial-source-picker"><label>Rechercher dans la mercuriale<input value={sourceSearch} onChange={(event) => setSourceSearch(event.target.value)} /></label><div className="mercurial-source-list">{selectable.map((row) => <button className="mercurial-source-choice" key={row.id} onClick={() => { controller.addFromMercuriale(row); setAddSource(false); }} type="button"><strong>{row.description}</strong><span>{row.supplierName} · {row.unit ?? "Unité à compléter"} · {row.unitPrice ?? "Prix à compléter"}</span></button>)}</div></div> : null}
  </section>;
}
