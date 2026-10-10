"use client";

import { useRef, useState } from "react";
import type { PageMetadata } from "@/lib/ui/documents-controller";

export interface DocumentSummaryMercurial {
  id: string;
  filename: string;
  status: string;
  issues: string[];
  createdAt: string;
  task: { status: string; attempts: number; lastErrorCode: string | null } | null;
  invoices: Array<{ id: string; status: string; reasons: string[] }>;
}

export interface ImportIssuesMercurial {
  total: number;
  start?: number;
  nextCursor?: string | null;
  items: Array<{ kind: "archive" | "gmail"; sourceId: string; code: string; offset?: number }>;
}

const statusLabel = (status: string) => ({ queued: "En attente", processing: "En cours", completed: "Terminé", failed: "Échec", suspended: "En pause", conflict: "À vérifier", duplicate: "Déjà importé" })[status as "queued"] ?? "À vérifier";
const issueLabel = (code: string) => ({ message_invalid: "Message d’archive illisible", message_limit: "Message trop volumineux", attachment_missing: "Pièce jointe manquante", attachment_limit: "Pièce jointe trop volumineuse", invalid_pdf: "PDF illisible", pdf_too_large: "PDF trop volumineux", gmail_authorization: "Autorisation Gmail à renouveler", gmail_quota: "Gmail temporairement indisponible", gmail_timeout: "Gmail n’a pas répondu", collection_failed: "Collecte interrompue", source_failed: "Message ou pièce jointe à vérifier", codex_suspended: "Traitement quotidien en pause", download_failed: "Téléchargement de l’original interrompu" })[code as "message_invalid"] ?? "Import à vérifier";
const invoiceStatusLabel = (status: string) => ({ accepted: "Facture retenue", completed: "Facture retenue", indeterminate: "Facture à vérifier", excluded: "Facture écartée", duplicate: "Facture déjà présente" })[status as "accepted"] ?? "Facture à vérifier";
const billingReasonLabels: Record<string, string> = {"visual_source_context_missing": "Source de facture à compléter", "visual_source_exclusive_pages": "Pages de facture à confirmer", "visual_source_review_pages": "Pages inspectées à confirmer", "visual_source_native_pages": "Pages originales à confirmer", "visual_source_identity_binding": "Lien de l’inspection à confirmer", "visual_source_invoice_number": "Numéro de facture à confirmer", "visual_source_frame_pages": "Référence à confirmer sur chaque page", "visual_source_frame_rectangle": "Zone de référence à confirmer", "visual_source_frame_quote": "Présentation de la référence à confirmer", "visual_source_frame_cells": "Colonnes de la référence à confirmer", "visual_source_frame_split_title": "Titre et référence à confirmer", "visual_source_frame_number_first": "Libellé de référence à confirmer", "visual_source_frame_reference_missing": "Numéro absent de la référence inspectée", "visual_source_frame_date_conflict": "Date de facture contradictoire", "visual_source_frame_anchor": "Référence de facture non repérée", "visual_source_panel_frame": "Références dans les blocs à confirmer", "billing_reassessment_available": "Facturation corroborée, prix à réévaluer", "visual_billing_invalid_contract": "Analyse de la facturation incomplète", "visual_billing_uncertain": "Lecture du destinataire incertaine", "visual_billing_source_ownership": "Référence ou pages de facture à confirmer", "visual_billing_panel_selection": "Bloc de facturation à confirmer", "visual_billing_current_party_conflict": "Identité de facturation contradictoire", "visual_billing_postal_configuration": "Adresse de facturation à configurer", "visual_billing_whole_recipient": "Nom, adresse ou TVA du destinataire à confirmer", "visual_billing_issuer_unproven": "Identité du fournisseur à confirmer", "visual_billing_native_conflict": "Lecture des blocs de facture à confirmer", "visual_billing_payment_conflict": "Destinataire du paiement à confirmer", "visual_billing_competing_panel": "Plusieurs destinataires possibles", "native_billing_invalid_contract": "Inspection de la facture incomplète", "native_billing_source_or_role_conflict": "Inspection de la facture à compléter", "native_billing_semantic_conflict": "Destinataire de facturation incertain", "native_billing_postal_configuration": "Adresse de facturation à configurer", "native_billing_source_conflict": "Blocs de facturation à confirmer", "native_v3_context_unavailable": "Analyse de la facture à compléter"};
const invoiceReasonLabel = (reason: string) => billingReasonLabels[reason] ?? ({ buyer_identity_unestablished: "Destinataire de la facture non établi", buyer_billing_role_unestablished: "Facturation au restaurant à confirmer", buyer_payment_role_conflict: "Destinataire du paiement à vérifier", party_role: "Rôles du fournisseur et de l’acheteur à vérifier", sales_role: "Facture d’achat ou de vente à vérifier", supplier_identity_missing: "Fournisseur non établi", invoice_date_missing: "Date de facture manquante", invoice_number_missing: "Numéro de facture manquant", invoice_currency_missing: "Devise de la facture manquante", invoice_duplicate: "Facture déjà présente", invoice_version_conflict: "Version de facture à vérifier", restaurant_is_seller: "Le restaurant est l’émetteur", excluded_document_kind: "Document non retenu comme achat", unknown_document_kind: "Nature du document à vérifier", extraction_invoice_issues: "Lecture de la facture incomplète", invoice_reconciliation_unmatched: "Montants de facture à vérifier" })[reason as "buyer_identity_unestablished"] ?? "Motif à vérifier";

interface PageNavigation {
  canPrevious: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onFirst: () => void;
}
function Pages({label, metadata, count, navigation, busy}: {label:"Documents"|"Éléments à vérifier"; metadata:PageMetadata; count:number; navigation?:PageNavigation; busy?:boolean}) {
  return <nav aria-label={label === "Documents" ? "Pages des documents" : "Pages des éléments à vérifier"} className="mercurial-document-actions">
    <p className="muted" aria-live="polite">{count ? `${label} ${metadata.start}–${metadata.start + count - 1} sur ${metadata.total}` : `${metadata.total} ${label.toLocaleLowerCase()} au total`}</p>
    {navigation ? <><button type="button" className="button outline" disabled={busy || !navigation.canPrevious} onClick={navigation.onFirst}>Première page</button><button type="button" className="button outline" disabled={busy || !navigation.canPrevious} onClick={navigation.onPrevious}>Précédente</button><button type="button" className="button outline" disabled={busy || !metadata.nextCursor} onClick={navigation.onNext}>Suivante</button></> : null}
  </nav>;
}
export function DocumentsMercurialView({ scheduledImports = false, documents, importIssues, pagination, documentNavigation, issueNavigation, busy, error, onRefresh, onReset, onUpload, onRetry, onReassess }: {
  scheduledImports?: boolean;
  documents: DocumentSummaryMercurial[]; importIssues?: ImportIssuesMercurial; pagination?:PageMetadata;
  documentNavigation?:PageNavigation; issueNavigation?:PageNavigation; busy?:boolean; error?:string;
  onRefresh?:()=>void; onReset?:()=>void;
  onUpload: (file: File) => Promise<void>; onRetry: (id: string) => Promise<void>; onReassess?: (id: string) => Promise<void>
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [reassessing, setReassessing] = useState<string | null>(null);
  const upload = async (file?: File) => {
    if (!file) return;
    if (!file.name.toLocaleLowerCase().endsWith(".pdf") || file.size > 4 * 1024 * 1024) { setMessage("Choisissez un PDF de 4 Mo maximum."); return; }
    setUploading(true);
    setMessage("Envoi du PDF…");
    try { await onUpload(file); setMessage(scheduledImports ? "PDF reçu. Il sera analysé lors du traitement quotidien." : "PDF reçu. Son traitement continue en arrière-plan."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Envoi impossible. Réessayez."); }
    finally { setUploading(false); if (picker.current) picker.current.value = ""; }
  };
  return <section className="mercurial-page" aria-labelledby="documents-title"><div className="mercurial-heading"><div><p className="mercurial-eyebrow">Factures d’achat</p><h1 id="documents-title">Documents</h1><p className="muted">Les prix de la mercuriale arrivent après traitement des factures retenues.</p></div><button className="button primary" type="button" disabled={uploading} onClick={() => picker.current?.click()}>{uploading ? "Envoi…" : "Importer un PDF"}</button><input ref={picker} type="file" accept=".pdf,application/pdf" aria-label="PDF à importer" hidden onChange={(event) => void upload(event.target.files?.[0])} /></div>
    {message ? <p role="status" aria-live="polite">{message}</p> : null}
    {error ? <div role="alert"><p>{error}</p><button type="button" className="button outline" disabled={busy} onClick={onReset}>Revenir aux premières pages</button></div> : null}
    {onRefresh ? <button className="button outline" type="button" disabled={busy} onClick={onRefresh}>{busy ? "Chargement…" : "Actualiser cette page"}</button> : null}
    {pagination ? <Pages label="Documents" metadata={pagination} count={documents.length} navigation={documentNavigation} busy={busy} /> : null}
    <div className="mercurial-document-list" aria-busy={busy}>{documents.map((document) => <article className="mercurial-document" key={document.id}><div><h2>{document.filename}</h2><p className="muted">{new Date(document.createdAt).toLocaleDateString("fr-FR")} · {statusLabel(document.task?.status ?? document.status)}{document.task ? ` · tentative ${document.task.attempts}` : ""}</p>{scheduledImports && document.task?.status === "queued" ? <p className="muted">Analyse prévue lors du traitement quotidien.</p> : null}{(scheduledImports ? document.task?.status === "processing" : ["queued", "processing"].includes(document.task?.status ?? document.status)) ? <progress aria-label={`Traitement de ${document.filename}`} /> : null}{document.issues.length ? <p className="mercurial-reason">{document.issues.join(" · ")}</p> : null}{document.invoices.length ? <ul className="mercurial-invoice-list">{document.invoices.map((invoice, index) => <li key={invoice.id}>Facture {index + 1} · {invoiceStatusLabel(invoice.status)}{invoice.reasons.length ? <small className="mercurial-reason">{invoice.reasons.map(invoiceReasonLabel).join(" · ")}</small> : null}</li>)}</ul> : null}</div><div className="mercurial-document-actions"><a className="button outline" href={`/api/mercurial/documents/${encodeURIComponent(document.id)}/original`} target="_blank" rel="noopener noreferrer">Ouvrir l’original</a>{["failed", "suspended"].includes(document.task?.status ?? "") ? <button className="button outline" type="button" onClick={() => void onRetry(document.id)}>Réessayer</button> : null}{onReassess && document.task?.status === "completed" && document.status === "completed" && document.invoices.some(invoice => invoice.status === "indeterminate") ? <button className="button outline" type="button" disabled={Boolean(reassessing)} onClick={() => { setReassessing(document.id); void onReassess(document.id).finally(() => setReassessing(null)); }}>{reassessing === document.id ? "Réévaluation…" : "Réévaluer les prix"}</button> : null}</div></article>)}</div>
    {!documents.length ? <p className="muted">{pagination?.total ? "Aucun document sur cette page." : "Aucun document pour le moment."}</p> : null}
    {importIssues && (importIssues.total > 0 || issueNavigation?.canPrevious) ? <section className="mercurial-history" aria-labelledby="import-issues-title"><h2 id="import-issues-title">{importIssues.total} éléments à vérifier</h2><p className="muted">Certains messages n’ont pas fourni de PDF exploitable.</p><Pages label="Éléments à vérifier" metadata={{total:importIssues.total,start:importIssues.start ?? 1,nextCursor:importIssues.nextCursor ?? null}} count={importIssues.items.length} navigation={issueNavigation} busy={busy} />{!importIssues.items.length ? <p className="muted">Aucun élément sur cette page.</p> : null}<ul>{importIssues.items.map((issue, index) => <li key={`${issue.kind}-${issue.sourceId}-${index}`}>{issueLabel(issue.code)} · {issue.kind === "gmail" ? "Gmail" : "Archive locale"}</li>)}</ul></section> : null}
  </section>;
}
