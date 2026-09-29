"use client";

import { useRef, useState } from "react";
import type { PageMetadata } from "@/lib/ui-v2/documents-controller";

export interface DocumentSummaryV2 {
  id: string;
  filename: string;
  status: string;
  issues: string[];
  createdAt: string;
  task: { status: string; attempts: number; lastErrorCode: string | null } | null;
  invoices: Array<{ id: string; status: string; reasons: string[] }>;
}

export interface ImportIssuesV2 {
  total: number;
  start?: number;
  nextCursor?: string | null;
  items: Array<{ kind: "archive" | "gmail"; sourceId: string; code: string; offset?: number }>;
}

const statusLabel = (status: string) => ({ queued: "En attente", processing: "En cours", completed: "Terminé", failed: "Échec", suspended: "En pause", conflict: "À vérifier", duplicate: "Déjà importé" })[status as "queued"] ?? "À vérifier";
const issueLabel = (code: string) => ({ message_invalid: "Message d’archive illisible", message_limit: "Message trop volumineux", attachment_missing: "Pièce jointe manquante", attachment_limit: "Pièce jointe trop volumineuse", invalid_pdf: "PDF illisible", pdf_too_large: "PDF trop volumineux", gmail_authorization: "Autorisation Gmail à renouveler", gmail_quota: "Gmail temporairement indisponible", gmail_timeout: "Gmail n’a pas répondu", collection_failed: "Collecte interrompue" })[code as "message_invalid"] ?? "Import à vérifier";
const invoiceStatusLabel = (status: string) => ({ accepted: "Facture retenue", completed: "Facture retenue", indeterminate: "Facture à vérifier", excluded: "Facture écartée", duplicate: "Facture déjà présente" })[status as "accepted"] ?? "Facture à vérifier";
const invoiceReasonLabel = (reason: string) => ({ buyer_identity_unestablished: "Destinataire de la facture non établi", supplier_identity_missing: "Fournisseur non établi", invoice_date_missing: "Date de facture manquante", invoice_number_missing: "Numéro de facture manquant", invoice_currency_missing: "Devise de la facture manquante", invoice_duplicate: "Facture déjà présente", invoice_version_conflict: "Version de facture à vérifier", restaurant_is_seller: "Le restaurant est l’émetteur", excluded_document_kind: "Document non retenu comme achat", unknown_document_kind: "Nature du document à vérifier", extraction_invoice_issues: "Lecture de la facture incomplète", invoice_reconciliation_unmatched: "Montants de facture à vérifier" })[reason as "buyer_identity_unestablished"] ?? "Motif à vérifier";

interface PageNavigation {
  canPrevious: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onFirst: () => void;
}
function Pages({label, metadata, count, navigation, busy}: {label:"Documents"|"Éléments à vérifier"; metadata:PageMetadata; count:number; navigation?:PageNavigation; busy?:boolean}) {
  return <nav aria-label={label === "Documents" ? "Pages des documents" : "Pages des éléments à vérifier"} className="v2-document-actions">
    <p className="muted" aria-live="polite">{count ? `${label} ${metadata.start}–${metadata.start + count - 1} sur ${metadata.total}` : `${metadata.total} ${label.toLocaleLowerCase()} au total`}</p>
    {navigation ? <><button type="button" className="button outline" disabled={busy || !navigation.canPrevious} onClick={navigation.onFirst}>Première page</button><button type="button" className="button outline" disabled={busy || !navigation.canPrevious} onClick={navigation.onPrevious}>Précédente</button><button type="button" className="button outline" disabled={busy || !metadata.nextCursor} onClick={navigation.onNext}>Suivante</button></> : null}
  </nav>;
}
export function DocumentsV2View({ documents, importIssues, pagination, documentNavigation, issueNavigation, busy, error, onRefresh, onReset, onUpload, onRetry }: {
  documents: DocumentSummaryV2[]; importIssues?: ImportIssuesV2; pagination?:PageMetadata;
  documentNavigation?:PageNavigation; issueNavigation?:PageNavigation; busy?:boolean; error?:string;
  onRefresh?:()=>void; onReset?:()=>void;
  onUpload: (file: File) => Promise<void>; onRetry: (id: string) => Promise<void>
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const upload = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLocaleLowerCase().endsWith(".pdf") || file.size > 4 * 1024 * 1024) { setMessage("Choisissez un PDF de 4 Mo maximum."); return; }
    setUploading(true);
    setMessage("Envoi du PDF…");
    try { await onUpload(file); setMessage("PDF reçu. Son traitement continue en arrière-plan."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Envoi impossible. Réessayez."); }
    finally { setUploading(false); if (picker.current) picker.current.value = ""; }
  };
  return <section className="v2-page" aria-labelledby="documents-title"><div className="v2-heading"><div><p className="v2-eyebrow">Factures d’achat</p><h1 id="documents-title">Documents</h1><p className="muted">Les prix de la mercuriale arrivent après traitement des factures retenues.</p></div><button className="button primary" type="button" disabled={uploading} onClick={() => picker.current?.click()}>{uploading ? "Envoi…" : "Importer un PDF"}</button><input ref={picker} type="file" accept=".pdf,application/pdf" aria-label="PDF à importer" hidden onChange={(event) => void upload(event.target.files?.[0])} /></div>
    {message ? <p role="status" aria-live="polite">{message}</p> : null}
    {error ? <div role="alert"><p>{error}</p><button type="button" className="button outline" disabled={busy} onClick={onReset}>Revenir aux premières pages</button></div> : null}
    {onRefresh ? <button className="button outline" type="button" disabled={busy} onClick={onRefresh}>{busy ? "Chargement…" : "Actualiser cette page"}</button> : null}
    {pagination ? <Pages label="Documents" metadata={pagination} count={documents.length} navigation={documentNavigation} busy={busy} /> : null}
    <div className="v2-document-list" aria-busy={busy}>{documents.map((document) => <article className="v2-document" key={document.id}><div><h2>{document.filename}</h2><p className="muted">{new Date(document.createdAt).toLocaleDateString("fr-FR")} · {statusLabel(document.task?.status ?? document.status)}{document.task ? ` · tentative ${document.task.attempts}` : ""}</p>{["queued", "processing"].includes(document.task?.status ?? document.status) ? <progress aria-label={`Traitement de ${document.filename}`} /> : null}{document.issues.length ? <p className="v2-reason">{document.issues.join(" · ")}</p> : null}{document.invoices.length ? <ul className="v2-invoice-list">{document.invoices.map((invoice, index) => <li key={invoice.id}>Facture {index + 1} · {invoiceStatusLabel(invoice.status)}{invoice.reasons.length ? <small className="v2-reason">{invoice.reasons.map(invoiceReasonLabel).join(" · ")}</small> : null}</li>)}</ul> : null}</div><div className="v2-document-actions"><a className="button outline" href={`/api/v2/documents/${encodeURIComponent(document.id)}/original`} target="_blank" rel="noopener noreferrer">Ouvrir l’original</a>{["failed", "suspended"].includes(document.task?.status ?? "") ? <button className="button outline" type="button" onClick={() => void onRetry(document.id)}>Réessayer</button> : null}</div></article>)}</div>
    {!documents.length ? <p className="muted">{pagination?.total ? "Aucun document sur cette page." : "Aucun document pour le moment."}</p> : null}
    {importIssues && (importIssues.total > 0 || issueNavigation?.canPrevious) ? <section className="v2-history" aria-labelledby="import-issues-title"><h2 id="import-issues-title">{importIssues.total} éléments à vérifier</h2><p className="muted">Certains messages n’ont pas fourni de PDF exploitable.</p><Pages label="Éléments à vérifier" metadata={{total:importIssues.total,start:importIssues.start ?? 1,nextCursor:importIssues.nextCursor ?? null}} count={importIssues.items.length} navigation={issueNavigation} busy={busy} />{!importIssues.items.length ? <p className="muted">Aucun élément sur cette page.</p> : null}<ul>{importIssues.items.map((issue, index) => <li key={`${issue.kind}-${issue.sourceId}-${index}`}>{issueLabel(issue.code)} · {issue.kind === "gmail" ? "Gmail" : "Archive locale"}</li>)}</ul></section> : null}
  </section>;
}
