import type { InvoiceDocument } from "./types";
import { isShadowEvidence } from "./acceptance";

export function documentConfirmationBlocker(document: InvoiceDocument): string | undefined {
  if (isShadowEvidence(document)) return "Analyse en mode ombre : aucune confirmation autorisée.";
  if (document.status === "rejected") return "Document rejeté : la confirmation est impossible.";
  if (document.duplicateKind === "business" || document.isDuplicatePrint) return "Doublon exclu des totaux : la confirmation ne rétablirait pas ses prix.";
  if (document.reconciliationFailures?.length) return "Totaux non réconciliés : la confirmation ne rétablirait pas ses prix.";
  if (document.status === "failed") return "Extraction en échec : réessayez l'extraction depuis l'original avant de confirmer.";
  if (document.kind === "unknown") return "Nature du document indéterminée : réessayez l'extraction avant de confirmer.";
  if (document.lineIds.length === 0 && document.totals?.ht === undefined) return "Document sans ligne ni total : réessayez l'extraction avant de confirmer.";
  return undefined;
}
