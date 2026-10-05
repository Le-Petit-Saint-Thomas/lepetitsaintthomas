import { normalizeIssuer } from "./importer/parser";
import type { Ledger } from "./types";

const FIXTURE_DOCUMENT_IDS = new Set(["document-synthetic-001", "document-synthetic-002"]);
const FIXTURE_PRODUCT_IDS = new Set(["product-farine-t65", "product-huile-olive", "product-serviette"]);
const FIXTURE_LINE_IDS = new Set(["line-synthetic-001", "line-synthetic-002", "line-synthetic-003"]);

function isFixtureDocument(id: string): boolean {
  return FIXTURE_DOCUMENT_IDS.has(id);
}

function withoutSeedFixtures(ledger: Ledger): Ledger {
  const hasRealDocuments = ledger.documents.some((document) => !isFixtureDocument(document.id));
  if (!hasRealDocuments) return ledger;
  const documents = ledger.documents.filter((document) => !isFixtureDocument(document.id));
  const products = ledger.products.filter((product) => !FIXTURE_PRODUCT_IDS.has(product.id));
  const lines = ledger.lines.filter((line) => !FIXTURE_LINE_IDS.has(line.id) && !isFixtureDocument(line.documentId));
  const productIds = new Set(products.map((product) => product.id));
  return {
    ...ledger,
    documents,
    products,
    lines,
    stocks: (ledger.stocks ?? []).filter((stock) => productIds.has(stock.productId)),
  };
}

/**
 * Whitelist the fields that may leave the private local ledger. Mailbox
 * subjects, senders, raw filenames, references and extracted source text stay
 * in the local store for import traceability only.
 */
export function publicLedger(ledger: Ledger): Ledger {
  const visible = withoutSeedFixtures(ledger);
  const { stockProjectionPending: _stockProjectionPending, ...publicVisible } = visible;
  const productNames = new Map(visible.products.map((product) => [product.id, product.name]));
  return {
    ...publicVisible,
    imports: visible.imports.map((run) => ({
      ...run,
      failures: run.failures.map(() => "Échec d'import enregistré localement."),
      resumeCursor: run.resumeCursor ? {
        mailboxPath: "selected-mailbox",
        ordinal: run.resumeCursor.ordinal,
        byteOffset: run.resumeCursor.byteOffset,
      } : undefined,
    })),
    documents: visible.documents.map(({ sourceMessageId: _sourceMessageId, sourceMailboxPath: _sourceMailboxPath, sourceOrdinal: _sourceOrdinal, sourceByteOffset: _sourceByteOffset, sourcePartPath: _sourcePartPath, sourceSubject: _sourceSubject, sourceFrom: _sourceFrom, reference: _reference, extractedTextPreview: _extractedTextPreview, retryAttemptId: _retryAttemptId, provenance, ...document }) => ({
      ...document,
      supplier: normalizeIssuer(document.supplier),
      filename: `document-${document.id}.pdf`,
      storagePath: "",
      originalAvailable: Boolean(document.storagePath),
      provenance: provenance?.map(({ sourceMessageId: _messageId, sourceMailboxPath: _mailboxPath, sourceSubject: _subject, sourceFrom: _from, ...safe }) => safe),
    })),
    lines: visible.lines.map(({ invoiceReference: _invoiceReference, evidence, ...line }) => ({
      ...line,
      supplier: normalizeIssuer(line.supplier),
      originalDescription: line.productId ? productNames.get(line.productId) ?? line.originalDescription : line.originalDescription,
      evidence: { source: evidence.source, page: evidence.page, text: "" },
    })),
  };
}
