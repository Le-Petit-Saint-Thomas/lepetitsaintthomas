import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { createInitialLedger, createSeedLedger } from "@/lib/fixtures";
import { contentHash } from "@/lib/store";
import type { InvoiceDocument, Ledger } from "@/lib/types";

const loadLedger = vi.hoisted(() => vi.fn());
const persistLedger = vi.hoisted(() => vi.fn());
const loadLedgerRevision = vi.hoisted(() => vi.fn());
const persistLedgerIfAbsent = vi.hoisted(() => vi.fn());
const persistLedgerIfRevision = vi.hoisted(() => vi.fn());
const ensureEstablishmentForUser = vi.hoisted(() => vi.fn());
const extractPdfText = vi.hoisted(() => vi.fn());

vi.mock("@/lib/pg-ledger", () => ({ LEDGER_ROW_ABSENT: -1, loadLedger, persistLedger, loadLedgerRecord: loadLedgerRevision, createLedgerRecord: persistLedgerIfAbsent, persistLedgerIfRevision, ensureEstablishmentForUser }));
vi.mock("./pdf", () => ({ extractPdfText }));

import { importPdf, retryDocumentFromOriginal } from "./service";

let storage: string | undefined;
let sessionLedger: Ledger;
const pdfBytes = Buffer.from("%PDF-retry");
const pdfHash = contentHash(pdfBytes);

function failedDocument(): InvoiceDocument {
  return {
    id: "doc-session",
    contentHash: pdfHash,
    filename: "scan.pdf",
    storagePath: `documents/${pdfHash}.pdf`,
    source: "upload",
    kind: "unknown",
    status: "failed",
    extractionState: "empty",
    lineIds: [],
    error: "Extraction de texte impossible.",
    importedAt: "2026-01-01T00:00:00.000Z",
  };
}

beforeEach(() => {
  process.env.INVOICE_LEDGER_BACKEND = "postgres";
  ensureEstablishmentForUser.mockResolvedValue("est-session");
  persistLedger.mockResolvedValue(undefined);
  sessionLedger = createInitialLedger();
  loadLedger.mockImplementation(async () => structuredClone(sessionLedger));
  loadLedgerRevision.mockImplementation(async () => ({ ledger: structuredClone(sessionLedger), revision: 0 }));
  persistLedgerIfRevision.mockImplementation(async (ledger: Ledger) => {
    sessionLedger = structuredClone(ledger);
    return true;
  });
});

afterEach(async () => {
  delete process.env.INVOICE_LEDGER_BACKEND;
  delete process.env.INVOICE_TRACKER_STORAGE;
  if (storage) await rm(storage, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  loadLedger.mockReset();
  persistLedger.mockReset();
  loadLedgerRevision.mockReset();
  persistLedgerIfAbsent.mockReset();
  persistLedgerIfRevision.mockReset();
  ensureEstablishmentForUser.mockReset();
  extractPdfText.mockReset();
});

describe("relance cloisonnée par établissement", () => {
  test.each([
    ["operator", "document"], ["operator", "line"],
    ["background", "document"], ["background", "line"],
    ["direct", "document"], ["direct", "line"],
  ] as const)("la relance %s conserve la provenance shadow de %s", async (mode, target) => {
    const document = { ...failedDocument(), ...(target === "document" ? { pipeline: "shadow-v1" as const } : {}) };
    sessionLedger.documents.push(document);
    if (target === "line") {
      const line = { ...createSeedLedger().lines[0]!, documentId: document.id, pipeline: "shadow-v1" as const };
      sessionLedger.lines.push(line);
      document.lineIds.push(line.id);
    }
    const before = structuredClone(sessionLedger);
    const result = mode === "operator"
      ? await retryDocumentFromOriginal(document.id, "user-session", { useExternalAi: false })
      : await importPdf({
        content: pdfBytes, filename: "scan.pdf", source: "upload", userId: "user-session", useExternalAi: false,
        ...(mode === "background" ? { retryFailedDocument: true } : { retryDocumentId: document.id }),
      });

    expect(result.status).toBe(mode === "operator" ? "not_retryable" : "duplicate");
    expect(sessionLedger).toEqual(before);
    expect(persistLedgerIfRevision).not.toHaveBeenCalled();
    expect(extractPdfText).not.toHaveBeenCalled();
  });

  test("ne relance que les documents trouvés dans le ledger de la session", async () => {
    const result = await retryDocumentFromOriginal("doc-d-un-autre-etablissement", "user-session");

    expect(result.status).toBe("not_found");
    expect(ensureEstablishmentForUser).toHaveBeenCalledWith("user-session");
    expect(loadLedgerRevision).toHaveBeenCalledWith("est-session");
    expect(persistLedgerIfRevision).not.toHaveBeenCalled();
    expect(extractPdfText).not.toHaveBeenCalled();
  });

  test("rejoue l'original et persiste dans l'établissement de la session", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-retry-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    await mkdir(path.join(storage, "documents"), { recursive: true });
    await writeFile(path.join(storage, "documents", `${pdfHash}.pdf`), pdfBytes);
    sessionLedger.documents.push(failedDocument());
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });

    const result = await retryDocumentFromOriginal("doc-session", "user-session", { useExternalAi: false });

    expect(result.status).toBe("retried");
    expect(result.document?.id).toBe("doc-session");
    expect(persistLedgerIfRevision).toHaveBeenCalledWith(
      expect.objectContaining({ documents: [expect.objectContaining({ id: "doc-session", status: "confirmed" })] }),
      "est-session",
      0
    );
    expect(extractPdfText).toHaveBeenCalledWith(`documents/${pdfHash}.pdf`, undefined);
  });
});
