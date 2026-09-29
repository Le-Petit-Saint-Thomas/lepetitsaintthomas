import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import * as XLSX from "xlsx";
import { afterEach, describe, expect, test, vi } from "vitest";

const extractPdfText = vi.hoisted(() => vi.fn());

vi.mock("./pdf", () => ({ extractPdfText }));

import { getMailboxImport, importPdf, retryDocumentFromOriginal, startMailboxImport } from "./service";
import { contentHash, mutateLedger, readLedger, readLedgerForWrite, storeDocument } from "../store";
import { applyLedgerAction } from "../actions";
import { matchEstablishmentLedger } from "../auto-match";
import { validatedPriceHistory } from "../pricing";
import { setTypeSafeClientForTests, TYPESAFE_MISSING_KEY_ERROR, TYPESAFE_STRUCTURE_ERROR } from "../ai/typesafe";
import { FLATTENED_OCR_INVOICE, flattenedInvoiceTypeSafeMock, mockTypeSafeClient } from "../ai/test-fixtures";

let storage: string | undefined;

/** The mailbox job persists its run after the progress state flips to done. */
async function waitForPersistedImportRun(): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    if ((await readLedger()).imports.length > 0) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error("Le journal d'import n'a pas été persisté.");
}

/** Explicit local tooling path: a mailbox directory the operator supplied. */
async function runLocalMailboxImport(raw: string, useExternalAi = false) {
  const root = await mkdtemp(path.join(os.tmpdir(), "invoice-mailbox-dir-"));
  try {
    await writeFile(path.join(root, "mbox"), raw);
    const started = startMailboxImport(root, undefined, { useExternalAi });
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const current = getMailboxImport(started.id);
      if (current?.state !== "running") return current ?? started;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    throw new Error("L'import mailbox local n'a pas terminé.");
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  }
}

afterEach(async () => {
  if (storage) await rm(storage, { recursive: true, force: true, maxRetries: 5, retryDelay: 20 });
  extractPdfText.mockReset();
  setTypeSafeClientForTests(undefined);
  delete process.env.INVOICE_TRACKER_STORAGE;
  delete process.env.TYPESAFE_API_KEY;
});

describe("import de documents", () => {
  test.each(["unavailable", "unsupported"] as const)("ne promeut pas une preuve TypeSafe %s après matching", async (mode) => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-acceptance-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({ method: "embedded-text", state: "embedded", text: [
      "Fournisseur: Fournisseur Synthétique", "Facture: TEST-ACCEPTANCE", "Date: 18/09/2026",
      "Farine | 2 | 1 kg | kg | 6,00 | 12,00", "Total HT: 12,00", "TVA: 0,00", "Total TTC: 12,00",
    ].join("\n") });
    setTypeSafeClientForTests(mockTypeSafeClient(({ questions }) => {
      if (mode === "unavailable") throw new Error("synthetic provider outage");
      const answers = questions.document_kind
        ? { document_kind: { type: "choice", choice: "invoice", confidence: .99 }, has_purchase_evidence: { type: "noul", noul: .99 } }
        : { line_supported: { type: "noul", noul: .05 }, packaging_sufficient: { type: "noul", noul: .99 } };
      return { model: "jev-1.13.0", answers };
    }));
    const result = await importPdf({ content: Buffer.from(`synthetic-${mode}`), filename: "synthetic.pdf", source: "upload" });
    const ledger = await readLedger();
    expect(result.document?.status).toBe("review");
    expect(ledger.lines).not.toHaveLength(0);
    expect(ledger.lines.every((line) => line.status === "review" && line.reviewReason?.includes("TypeSafe"))).toBe(true);
    expect(ledger.products).toEqual([]);
    expect(ledger.stocks).toEqual([]);
  });

  test("annuler pendant Jev arrête l'import sans publication même si le SDK répond ensuite", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-sdk-cancel-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({ method: "embedded-text", state: "embedded", text: FLATTENED_OCR_INVOICE });
    let entered!: () => void;
    let reply!: (value: unknown) => void;
    const started = new Promise<void>((resolve) => { entered = resolve; });
    const response = new Promise<unknown>((resolve) => { reply = resolve; });
    setTypeSafeClientForTests(mockTypeSafeClient(() => { entered(); return response; }));
    const controller = new AbortController();
    const cancelled = expect(importPdf({ content: Buffer.from("synthetic-cancel"), filename: "synthetic.pdf", source: "upload", signal: controller.signal })).rejects.toThrow("synthetic cancellation");
    await started;
    controller.abort(new Error("synthetic cancellation"));
    await cancelled;
    reply({ model: "jev-latest", answers: {} });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const ledger = await readLedgerForWrite();
    expect(ledger.documents).toEqual([]);
    expect(ledger.lines).toEqual([]);
    expect(ledger.products).toEqual([]);
    expect(ledger.stocks).toEqual([]);
  });

  test("déduplique deux pièces identiques par hash de contenu", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockRejectedValue(new Error("synthetic extraction failure"));
    const content = Buffer.from("synthetic PDF bytes");
    const first = await importPdf({ content, filename: "one.pdf", source: "upload", useExternalAi: false });
    const second = await importPdf({ content, filename: "renamed.pdf", source: "mailbox", sourceMessageId: "synthetic-message-1", sourceSubject: "Facture doublon", useExternalAi: false });
    expect(first.status).toBe("imported");
    expect(second.status).toBe("duplicate");
    const documents = (await readLedger()).documents;
    const matching = documents.filter((document) => document.contentHash === first.document?.contentHash);
    expect(matching).toHaveLength(1);
    expect(matching[0].provenance).toHaveLength(2);
  });

  test("rattache et confirme une ligne OCR exploitable sans file d'attente", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "ocr",
      state: "ocr_rotated",
      rotation: 180,
      text: [
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-OCR",
        "Date: 18/09/2026",
        "Courgette | 3 | 1 kg | kg | 2,20 | 6,60",
      ].join("\n"),
    });

    const result = await importPdf({ content: Buffer.from("ocr-pdf"), filename: "scan.pdf", source: "mailbox", useExternalAi: false });
    const ledger = await readLedger();
    const imported = ledger.lines.find((candidate) => candidate.documentId === result.document?.id);

    expect(imported).toMatchObject({ status: "confirmed", normalizedUnitPriceHT: 2.2 });
    expect(imported?.productId).toBeTruthy();
    expect(ledger.products.some((product) => product.id === imported?.productId && product.name.includes("Courgette"))).toBe(true);
    expect(ledger.stocks).toEqual([]);
  });

  test("intègre les lignes valides automatiquement et conserve les lignes ambiguës", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      text: [
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-42",
        "Date: 18/09/2026",
        "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
        "Serviette papier | 2 | carton | carton | 20,00 | 40,00",
        "Fromage | 4 | kg",
      ].join("\n"),
    });

    const result = await importPdf({ content: Buffer.from("synthetic PDF bytes"), filename: "facture.pdf", source: "upload", useExternalAi: false });
    const ledger = await readLedger();
    const importedLines = ledger.lines.filter((line) => line.documentId === result.document?.id);

    expect(result.document?.status).toBe("review");
    expect(importedLines).toHaveLength(3);
    expect(importedLines[0]).toMatchObject({ status: "confirmed", normalizedUnitPriceHT: 12.5 });
    expect(importedLines[0]?.productId).toBeTruthy();
    expect(ledger.products.some((product) => product.id === importedLines[0]?.productId && product.name.includes("Farine"))).toBe(true);
    expect(importedLines[1]).toMatchObject({ status: "review" });
    expect(importedLines[1]?.normalizedUnitPriceHT).toBeUndefined();
    expect(importedLines[1]?.reviewReason).toContain("Conditionnement");
    expect(importedLines[2]).toMatchObject({ status: "failed", originalDescription: "Fromage | 4 | kg" });
    expect(importedLines[2]?.normalizedUnitPriceHT).toBeUndefined();
    expect(result.document?.provenance?.[0]).toMatchObject({ source: "upload" });
  });

  test("préfère une facture structurée au PDF jumeau et garde les deux provenances", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Facture: FAC-TWIN", "Fournisseur: Ferme Exemple", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });

    const result = await importPdf({
      content: Buffer.from("pdf-twin"),
      filename: "invoice.pdf",
      source: "mailbox",
      sourceMessageId: "synthetic-twin-message",
      sourcePartPath: "2",
      useExternalAi: false,
      structuredEvidence: {
        contentHash: "structured-hash",
        partPath: "3",
        evidence: {
          filename: "invoice.xlsx",
          format: "xlsx",
          text: ["Facture: FAC-TWIN", "Fournisseur: Ferme Exemple", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 8,00 | 8,00"].join("\n"),
          kind: "invoice",
          hasInvoiceEvidence: true,
          hasFormula: false,
          macroBearing: false,
          rowCount: 4,
        },
      },
    });
    const ledger = await readLedger();
    const line = ledger.lines.find((candidate) => candidate.documentId === result.document?.id);
    expect(result.document).toMatchObject({ twinFormat: true, preferredSource: "spreadsheet", structuredContentHash: "structured-hash" });
    expect(result.document?.provenance).toHaveLength(2);
    expect(line).toMatchObject({ normalizedUnitPriceHT: 8, evidence: { source: "spreadsheet" } });
  });

  test("détecte le jumeau tableur dans le mailbox sans importer les tarifs seuls", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Facture: FAC-MBOX-TWIN", "Fournisseur: Ferme Exemple", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([
      ["FACTURE", "FAC-MBOX-TWIN"],
      ["Fournisseur", "Ferme Exemple"],
      ["Date de facture", "18/09/2026"],
      ["Farine T65", 1, "1 kg", "kg", "8.00", "8.00"],
    ]), "Invoice");
    const workbookBytes = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const raw = [
      "From supplier@example.test Sat Sep 19 10:00:00 2026",
      "Message-ID: <twin@example.test>",
      "Date: Sat, 19 Sep 2026 10:00:00 +0000",
      "Content-Type: multipart/mixed; boundary=twin",
      "",
      "--twin",
      "Content-Type: application/octet-stream; name=invoice.pdf",
      "Content-Disposition: attachment; filename=invoice.pdf",
      "Content-Transfer-Encoding: base64",
      "",
      Buffer.from("%PDF-synthetic").toString("base64"),
      "--twin",
      "Content-Type: application/octet-stream; name=invoice.xlsx",
      "Content-Disposition: attachment; filename=invoice.xlsx",
      "Content-Transfer-Encoding: base64",
      "",
      workbookBytes.toString("base64"),
      "--twin--",
      "",
    ].join("\n");
    await runLocalMailboxImport(raw);
    await waitForPersistedImportRun();
    const ledger = await readLedger();
    const document = ledger.documents.find((candidate) => candidate.sourceMessageId === "<twin@example.test>");
    const line = ledger.lines.find((candidate) => candidate.documentId === document?.id);
    expect(document).toMatchObject({ twinFormat: true, preferredSource: "spreadsheet" });
    expect(document?.provenance).toHaveLength(2);
    expect(line?.normalizedUnitPriceHT).toBe(8);
  });

  test("n'ajoute pas les exemples de démonstration au premier import réel", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 1,25 | 1,25"].join("\n"),
    });

    await importPdf({ content: Buffer.from("premier-import-reel"), filename: "facture.pdf", source: "upload", useExternalAi: false });
    const ledger = await readLedger();
    expect(ledger.documents.map((document) => document.filename)).toEqual(["facture.pdf"]);
    expect(ledger.lines.every((line) => line.documentId === ledger.documents[0]?.id)).toBe(true);
    expect(ledger.products.map((product) => product.id)).not.toContain("product-farine-t65");
    expect(ledger.products.some((product) => product.name.includes("Farine"))).toBe(true);
    expect(ledger.demo).not.toBe(true);
  });

  test("conserve un doublon métier lié mais l'exclut de la valorisation", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: [
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-77",
        "Date: 18/09/2026",
        "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
      ].join("\n"),
    });

    const first = await importPdf({ content: Buffer.from("first"), filename: "facture.pdf", source: "upload", useExternalAi: false });
    const second = await importPdf({ content: Buffer.from("second"), filename: "duplicata.pdf", source: "upload", useExternalAi: false });
    const ledger = await readLedger();
    const duplicate = ledger.documents.find((document) => document.id === second.document?.id);
    const duplicateLine = ledger.lines.find((line) => line.documentId === duplicate?.id);

    expect(first.document?.businessKey).toBeTruthy();
    expect(duplicate).toMatchObject({ duplicateOf: first.document?.id, duplicateKind: "business", duplicateExcluded: true });
    expect(duplicateLine).toMatchObject({ excludedFromValuation: true, status: "review" });
  });

  test("réconcilie les doublons métier et catalogue de deux imports concurrents", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const extracted = {
      method: "embedded-text" as const,
      state: "embedded" as const,
      text: [
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-177",
        "Date: 18/09/2026",
        "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
      ].join("\n"),
    };
    const releases: Array<(value: typeof extracted) => void> = [];
    extractPdfText.mockImplementation(() => new Promise<typeof extracted>((resolve) => { releases.push(resolve); }));

    const firstImport = importPdf({ content: Buffer.from("concurrent-first"), filename: "first.pdf", source: "upload", useExternalAi: false });
    const secondImport = importPdf({ content: Buffer.from("concurrent-second"), filename: "second.pdf", source: "upload", useExternalAi: false });
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[0]!(extracted);
    releases[1]!(extracted);
    await Promise.all([firstImport, secondImport]);

    const ledger = await readLedger();
    const documents = ledger.documents.filter((document) => document.businessKey);
    expect(documents).toHaveLength(2);
    expect(documents.filter((document) => !document.duplicateExcluded)).toHaveLength(1);
    expect(documents.filter((document) => document.duplicateExcluded)).toHaveLength(1);
    expect(ledger.products.filter((product) => /farine t65/i.test(product.name))).toHaveLength(1);
    const duplicate = documents.find((document) => document.duplicateExcluded)!;
    expect(ledger.lines.filter((line) => line.documentId === duplicate.id)).toEqual([
      expect.objectContaining({ excludedFromValuation: true, status: "review" }),
    ]);
  });

  test("remplace un canonique rejeté pendant un import concurrent", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const extracted = {
      method: "embedded-text" as const,
      state: "embedded" as const,
      text: [
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-177-B",
        "Date: 18/09/2026",
        "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
      ].join("\n"),
    };
    extractPdfText.mockResolvedValueOnce(extracted);
    const first = await importPdf({ content: Buffer.from("rejected-canonical"), filename: "first.pdf", source: "upload", useExternalAi: false });
    let releaseExtraction: (value: typeof extracted) => void = () => undefined;
    extractPdfText.mockImplementationOnce(() => new Promise((resolve) => { releaseExtraction = resolve; }));

    const replacementImport = importPdf({ content: Buffer.from("replacement-scan"), filename: "replacement.pdf", source: "upload", useExternalAi: false });
    await vi.waitFor(() => expect(extractPdfText).toHaveBeenCalledTimes(2));
    await applyLedgerAction({ type: "reject-document", documentId: first.document!.id });
    releaseExtraction(extracted);
    const replacement = await replacementImport;

    const ledger = await readLedger();
    expect(ledger.documents.find((document) => document.id === first.document!.id)?.status).toBe("rejected");
    expect(ledger.documents.find((document) => document.id === replacement.document!.id)).toMatchObject({ status: "confirmed", duplicateExcluded: false });
    expect(replacement.document?.duplicateOf).toBeUndefined();
    expect(ledger.lines.filter((line) => line.documentId === replacement.document!.id)).toEqual([
      expect.objectContaining({ status: "confirmed", excludedFromValuation: false }),
    ]);
  });

  test("conserve le document canonique lors de sa relance", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const text = [
      "Fournisseur: Ferme Exemple",
      "Facture: FAC-178",
      "Date: 18/09/2026",
      "Farine T65 | 10 | 1 kg | kg | 12,50 | 125,00",
      "Total HT: 125,00",
    ].join("\n");
    const retriedText = [
      "Fournisseur: Ferme Exemple",
      "Facture: FAC-178",
      "Date: 18/09/2026",
      "Farine T65 | 10 | 1 kg | kg | 13,00 | 130,00",
      "Total HT: 130,00",
    ].join("\n");
    extractPdfText
      .mockResolvedValueOnce({ method: "ocr", state: "ocr", text })
      .mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text })
      .mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text: retriedText });

    const canonical = await importPdf({ content: Buffer.from("canonical-review"), filename: "canonical.pdf", source: "upload", useExternalAi: false });
    const duplicate = await importPdf({ content: Buffer.from("excluded-copy"), filename: "duplicate.pdf", source: "upload", useExternalAi: false });
    expect(canonical.document).toMatchObject({ status: "review", duplicateExcluded: false });
    expect(duplicate.document).toMatchObject({ duplicateOf: canonical.document?.id, duplicateExcluded: true });
    const rejectedLineId = duplicate.document!.lineIds[0]!;
    await applyLedgerAction({ type: "reject-line", lineId: rejectedLineId });

    await expect(retryDocumentFromOriginal(canonical.document!.id, undefined, { useExternalAi: false })).resolves.toMatchObject({ status: "retried" });

    const ledger = await readLedger();
    const retriedCanonical = ledger.documents.find((document) => document.id === canonical.document!.id);
    const persistedDuplicate = ledger.documents.find((document) => document.id === duplicate.document!.id);
    expect(retriedCanonical).toMatchObject({ status: "confirmed", duplicateExcluded: false });
    expect(retriedCanonical?.duplicateOf).toBeUndefined();
    expect(persistedDuplicate).toMatchObject({ duplicateOf: canonical.document?.id, duplicateExcluded: true, status: "failed", reviewReason: expect.stringContaining("duplicate_amount_mismatch") });
    expect(ledger.lines.find((line) => line.id === rejectedLineId)).toMatchObject({ status: "rejected", reviewReason: "Rejetée par l'utilisateur.", excludedFromValuation: true });
    expect(validatedPriceHistory(ledger).map((line) => line.id)).not.toContain(rejectedLineId);
    expect(ledger.documents.filter((document) => !document.duplicateExcluded)).toHaveLength(1);
  });

  test("signale un conflit de montant entre deux réimpressions", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText
      .mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text: ["Fournisseur: Ferme Exemple", "Facture: FAC-79", "Date: 18/09/2026", "Farine | 1 | 1 kg | kg | 10,00 | 10,00", "Total HT: 10,00"].join("\n") })
      .mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text: ["Fournisseur: Ferme Exemple", "Facture: FAC-79", "Date: 18/09/2026", "Farine | 1 | 1 kg | kg | 12,00 | 12,00", "Total HT: 12,00"].join("\n") });

    const first = await importPdf({ content: Buffer.from("amount-one"), filename: "facture.pdf", source: "upload", useExternalAi: false });
    const second = await importPdf({ content: Buffer.from("amount-two"), filename: "reprint.pdf", source: "upload", useExternalAi: false });
    expect(second.document).toMatchObject({ duplicateOf: first.document?.id, status: "failed", reviewReason: expect.stringContaining("duplicate_amount_mismatch") });
  });

  test("un import identique démarré avant le premier commit préserve la correction opérateur", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const canonicalText = ["Fournisseur: Ferme Exemple", "Facture: FAC-79", "Date: 18/09/2026", "Farine | 1 | 1 kg | kg | 10,00 | 10,00", "Total HT: 10,00"].join("\n");
    const duplicateText = ["Fournisseur: Ferme Exemple", "Facture: FAC-79", "Date: 18/09/2026", "Farine | 1 | 1 kg | kg | 12,00 | 12,00", "Total HT: 12,00"].join("\n");
    extractPdfText.mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text: canonicalText });
    const canonical = await importPdf({ content: Buffer.from("race-canonical"), filename: "canonical.pdf", source: "upload", useExternalAi: false });
    const releases: Array<(value: { method: "embedded-text"; state: "embedded"; text: string }) => void> = [];
    extractPdfText.mockImplementation(() => new Promise((resolve) => { releases.push(resolve); }));
    const content = Buffer.from("race-duplicate");
    await storeDocument(content, contentHash(content), "duplicate.pdf");
    const source = (messageId: string) => ({ content, filename: "duplicate.pdf", source: "mailbox" as const, sourceMessageId: messageId, sourceMailboxPath: "gmail:connection-1", sourcePartPath: "0", retryFailedDocument: true, useExternalAi: false });
    const firstImport = importPdf(source("message-1"));
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    const secondImport = importPdf(source("message-2"));
    await vi.waitFor(() => expect(releases).toHaveLength(2));

    releases[0]!({ method: "embedded-text", state: "embedded", text: duplicateText });
    const first = await firstImport;
    expect(first.document).toMatchObject({ status: "failed", duplicateOf: canonical.document?.id });
    const before = (await readLedger()).lines.find((line) => line.documentId === first.document!.id)!;
    await applyLedgerAction({ type: "approve-line", lineId: before.id, unitPriceHT: 15 });
    const corrected = (await readLedger()).lines.find((line) => line.id === before.id)!;

    releases[1]!({ method: "embedded-text", state: "embedded", text: duplicateText });
    const second = await secondImport;
    expect(second).toMatchObject({ status: "duplicate", retryableFailure: true, document: { id: first.document?.id, status: "failed" } });
    const ledger = await readLedger();
    expect(ledger.documents).toHaveLength(2);
    expect(ledger.documents.find((document) => document.id === first.document?.id)).toMatchObject({ duplicateOf: canonical.document?.id, duplicateKind: "business", status: "failed" });
    expect(ledger.lines.filter((line) => line.documentId === first.document?.id)).toEqual([corrected]);
    expect(ledger.documents.find((document) => document.id === first.document?.id)?.provenance).toHaveLength(2);
  });

  test("un échec identique arrivé pendant l'extraction reste relançable sans doublon", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const canonicalText = ["Fournisseur: Ferme Exemple", "Facture: FAC-80", "Date: 18/09/2026", "Farine | 1 | 1 kg | kg | 10,00 | 10,00", "Total HT: 10,00"].join("\n");
    const duplicateText = ["Fournisseur: Ferme Exemple", "Facture: FAC-80", "Date: 18/09/2026", "Farine | 1 | 1 kg | kg | 12,00 | 12,00", "Total HT: 12,00"].join("\n");
    extractPdfText.mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text: canonicalText });
    await importPdf({ content: Buffer.from("recoverable-canonical"), filename: "canonical.pdf", source: "upload", useExternalAi: false });
    const releases: Array<(value: { method: "embedded-text"; state: "embedded"; text: string }) => void> = [];
    extractPdfText.mockImplementation(() => new Promise((resolve) => { releases.push(resolve); }));
    const content = Buffer.from("recoverable-duplicate");
    await storeDocument(content, contentHash(content), "duplicate.pdf");
    const input = { content, filename: "duplicate.pdf", source: "mailbox" as const, retryFailedDocument: true, useExternalAi: false };
    const firstImport = importPdf(input);
    // Filesystem reads can reorder arrivals at the extractor. Establish which
    // pending import owns the first release before starting its concurrent peer.
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    const secondImport = importPdf(input);
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases[0]!({ method: "embedded-text", state: "embedded", text: duplicateText });
    const first = await firstImport;
    releases[1]!({ method: "embedded-text", state: "embedded", text: duplicateText });
    await expect(secondImport).resolves.toMatchObject({ status: "duplicate", retryableFailure: true });

    extractPdfText.mockReset().mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text: duplicateText });
    const retried = await importPdf(input);
    expect(retried).toMatchObject({ status: "imported", document: { id: first.document?.id, status: "failed" } });
    const ledger = await readLedger();
    expect(ledger.documents).toHaveLength(2);
    expect(ledger.lines.filter((line) => line.documentId === first.document?.id)).toHaveLength(1);
  });

  test("classe un avoir sans le faire entrer dans les totaux", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: [
        "AVOIR",
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-78",
        "Date: 18/09/2026",
        "Farine T65 | 1 | 1 kg | kg | 12,50 | 12,50",
      ].join("\n"),
    });

    const result = await importPdf({ content: Buffer.from("credit"), filename: "avoir.pdf", source: "upload", useExternalAi: false });
    const ledger = await readLedger();
    const line = ledger.lines.find((candidate) => candidate.documentId === result.document?.id);
    expect(result.document).toMatchObject({ kind: "credit_note", status: "review" });
    expect(line).toMatchObject({ excludedFromValuation: true, status: "review" });
  });

  test("bloque un PDF chiffré sans tenter de le parser", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({ method: "embedded-text", state: "encrypted", text: "", error: "Incorrect password" });

    const result = await importPdf({ content: Buffer.from("encrypted"), filename: "protected.pdf", source: "upload", useExternalAi: false });
    expect(result.document).toMatchObject({ status: "failed", extractionState: "encrypted" });
    expect(result.document?.lineIds).toHaveLength(0);
  });

  test("n'importe pas un catalogue minoterie comme lignes confirmées", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: [
        "CATALOGUE FARINES 2026",
        "SAS MOULIN FICTIF",
        "Farine T65 bio 25 kg 3,20 5,5%",
        "Farine T80 25 kg 2,90 5,5%",
      ].join("\n"),
    });

    const result = await importPdf({ content: Buffer.from("mill-catalogue"), filename: "catalogue.pdf", source: "upload", useExternalAi: false });
    const ledger = await readLedger();
    const imported = ledger.lines.filter((line) => line.documentId === result.document?.id);
    expect(result.document).toMatchObject({ kind: "price_list", status: "review" });
    expect(imported).toEqual([]);
    expect(ledger.stocks).toEqual([]);
    expect(imported.every((line) => line.status !== "confirmed")).toBe(true);
  });

  test("renseigne le fournisseur depuis l'en-tête SAS sans champ étiqueté", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: [
        "SAS FERME DES LORIOTS",
        "FACTURE n° FAC-LL-18",
        "Date de facture : 18/09/2026",
        "Client : Restaurant Exemple",
        "Carottes | 5 | 1 kg | kg | 1,20 | 6,00",
        "Total HT: 6,00",
      ].join("\n"),
    });

    const result = await importPdf({ content: Buffer.from("letterhead-pdf"), filename: "facture-letterhead.pdf", source: "upload", useExternalAi: false });
    expect(result.document?.supplier).toBe("SAS FERME DES LORIOTS");
    const ledger = await readLedger();
    expect(ledger.stocks).toEqual([]);
  });

  test("rejette une liasse comptable sans créer de lignes ni de stock", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: `GRAND LIVRE\n${Array.from({ length: 12 }, (_, index) => `Page ${index + 1} / 744\nCompte 401 ${index},00`).join("\f")}`,
    });

    const result = await importPdf({ content: Buffer.from("grand-livre"), filename: "cloture.pdf", source: "upload", useExternalAi: false });
    const ledger = await readLedger();
    expect(result.document).toMatchObject({ kind: "irrelevant", status: "rejected" });
    expect(ledger.lines.filter((line) => line.documentId === result.document?.id)).toEqual([]);
    expect(ledger.stocks).toEqual([]);
  });

  test("enregistre une couverture body-only sans inventer de factures", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const messages = Array.from({ length: 100 }, (_, index) => [
      `From synthetic-${index}@example.test Tue Sep 15 10:00:00 2026`,
      `Message-ID: <synthetic-${index}@example.test>`,
      "Date: Tue, 15 Sep 2026 10:00:00 +0000",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "No attachment in this synthetic coverage message.",
      "",
    ].join("\n")).join("\n");
    const finished = await runLocalMailboxImport(messages);
    await waitForPersistedImportRun();
    expect(finished.state).toBe("done");
    expect(finished.sourceLabel).toBe("Dossier mailbox local");
    expect(finished).not.toHaveProperty("sourceRoot");
    expect(finished.coverage["2026-09"]).toMatchObject({ messages: 100, pdfOccurrences: 0, attachmentBlackout: true });
    expect(finished.discoveredDocuments).toBe(0);
    const ledger = await readLedger();
    expect(ledger.documents).toEqual([]);
    expect(ledger.lines).toEqual([]);
    expect(ledger.products).toEqual([]);
    expect(ledger.demo).not.toBe(true);
  });

  test("refuse un import réel sans TypeSafe/Jev", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    delete process.env.TYPESAFE_API_KEY;
    await expect(importPdf({ content: Buffer.from("needs-jev"), filename: "facture.pdf", source: "upload" })).rejects.toThrow(TYPESAFE_MISSING_KEY_ERROR);
    expect((await readLedger()).documents.some((document) => document.filename === "facture.pdf")).toBe(false);
  });

  test("laisse le parseur déterministe seul quand l'IA est désactivée", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "ocr",
      state: "ocr",
      text: "FACTURE n° FAC-OCR-12 Date de facture : 12/03/2026 SAS MOULIN DU VAL Farine T65 25 kg 4 12,40 49,60 Huile olive 5 L 1 8,90 8,90 Total HT 58,50 TVA 7,51 Total TTC 66,01",
    });
    const result = await importPdf({ content: Buffer.from("flat-ocr-off"), filename: "scan.pdf", source: "upload", useExternalAi: false });
    const ledger = await readLedger();
    const imported = ledger.lines.filter((line) => line.documentId === result.document?.id);
    expect(imported.some((line) => line.status === "confirmed" && line.quantity === 4 && line.unitPriceHT === 12.4)).toBe(false);
    expect(ledger.stocks).toEqual([]);
  });

  test("reconstitue des lignes OCR aplaties avec un client TypeSafe", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const text = "FACTURE n° FAC-OCR-12 Date de facture : 12/03/2026 SAS MOULIN DU VAL Farine T65 25 kg 4 12,40 49,60 Huile olive 5 L 1 8,90 8,90 Total HT 58,50 TVA 7,51 Total TTC 66,01";
    extractPdfText.mockResolvedValue({ method: "ocr", state: "ocr", text });
    setTypeSafeClientForTests(flattenedInvoiceTypeSafeMock());
    const result = await importPdf({ content: Buffer.from("flat-ocr-on"), filename: "scan.pdf", source: "mailbox" });
    const ledger = await readLedger();
    const imported = ledger.lines.filter((line) => line.documentId === result.document?.id);
    expect(result.document?.supplier).toMatch(/moulin du val/i);
    expect(result.document?.invoiceDate).toBe("2026-03-12");
    expect(imported).toHaveLength(2);
    const farine = imported.find((line) => /farine t65/i.test(line.originalDescription));
    expect(farine).toMatchObject({ quantity: 4, unitPriceHT: 12.4, totalHT: 49.6 });
    expect(farine?.normalizedUnitPriceHT).toBeTruthy();
    expect(ledger.stocks).toEqual([]);
  });

  test("relance un document en échec depuis l'original sans le dupliquer", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockRejectedValueOnce(new Error("pdftotext indisponible"));
    const first = await importPdf({ content: Buffer.from("retryable-pdf"), filename: "scan.pdf", source: "upload", useExternalAi: false });
    expect(first.document).toMatchObject({ status: "failed" });
    const documentId = first.document?.id as string;
    expect((await readLedger()).documents).toHaveLength(1);

    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });
    const retried = await retryDocumentFromOriginal(documentId, undefined, { useExternalAi: false });
    expect(retried.status).toBe("retried");

    const ledger = await readLedger();
    const documents = ledger.documents.filter((document) => document.contentHash === first.document?.contentHash);
    expect(documents).toHaveLength(1);
    expect(documents[0]).toMatchObject({ id: documentId, status: "confirmed" });
    const lines = ledger.lines.filter((line) => line.documentId === documentId);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.productId).toBeTruthy();
    expect(ledger.stocks).toEqual([]);

    // Retrying again is still idempotent: one document, one set of lines.
    await retryDocumentFromOriginal(documentId, undefined, { useExternalAi: false });
    const afterSecondRetry = await readLedger();
    expect(afterSecondRetry.documents.filter((document) => document.contentHash === first.document?.contentHash)).toHaveLength(1);
    expect(afterSecondRetry.lines.filter((line) => line.documentId === documentId)).toHaveLength(1);
  });

  test("remplace l'état d'échec sans dupliquer quand la relance échoue encore", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockRejectedValue(new Error("pdftotext indisponible"));
    const first = await importPdf({ content: Buffer.from("still-failing"), filename: "scan.pdf", source: "upload", useExternalAi: false });

    const retried = await retryDocumentFromOriginal(first.document?.id as string, undefined, { useExternalAi: false });
    expect(retried).toMatchObject({ status: "retried", error: "Extraction PDF impossible. Importez une copie corrigée du document." });
    const ledger = await readLedger();
    expect(ledger.documents).toHaveLength(1);
    expect(ledger.documents[0]).toMatchObject({ id: first.document?.id, status: "failed" });
    expect(ledger.lines).toEqual([]);
  });

  test.each([
    ["review", "extraction"], ["review", "empty"], ["review", "structure"],
    ["failed", "extraction"], ["failed", "empty"], ["failed", "structure"],
  ] as const)("conserve les corrections d'un document %s après un échec %s", async (status, failure) => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-retry-lines-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const content = Buffer.from(`retry-lines-${status}-${failure}`);
    extractPdfText.mockResolvedValue({
      method: "embedded-text", state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });
    const first = await importPdf({ content, filename: "scan.pdf", source: "upload", useExternalAi: false });
    const documentId = first.document!.id;
    await mutateLedger(undefined, (ledger) => {
      const document = ledger.documents.find((candidate) => candidate.id === documentId)!;
      document.status = status;
      document.reviewReason = "Décision opérateur précédente";
      const line = ledger.lines.find((candidate) => candidate.documentId === documentId)!;
      line.status = "review";
      line.reviewReason = "Conditionnement corrigé";
      line.packSizeValue = 12;
      line.unitPriceHT = 23.5;
      return { result: undefined };
    });
    const before = await readLedgerForWrite();
    const previousLines = before.lines.filter((line) => line.documentId === documentId);

    if (failure === "extraction") extractPdfText.mockRejectedValue(new Error("synthetic extraction failure"));
    else if (failure === "empty") extractPdfText.mockResolvedValue({ method: "embedded-text", state: "empty", text: "", error: "Texte indisponible" });
    else {
      extractPdfText.mockResolvedValue({ method: "ocr", state: "ocr", text: FLATTENED_OCR_INVOICE });
      setTypeSafeClientForTests(mockTypeSafeClient(({ questions }) => {
        if (Object.keys(questions).some((key) => key.startsWith("row_"))) throw new Error("synthetic structure failure");
        return { model: "jev-latest", answers: {} };
      }));
    }

    const retried = await retryDocumentFromOriginal(documentId, undefined, { useExternalAi: failure === "structure" });
    const after = await readLedgerForWrite();
    expect(retried).toMatchObject({ status: "retried", document: { id: documentId, status: "failed" } });
    expect(retried.error).toBe(failure === "structure" ? TYPESAFE_STRUCTURE_ERROR : failure === "empty" ? "Texte indisponible" : "Extraction PDF impossible. Importez une copie corrigée du document.");
    expect(after.documents).toHaveLength(1);
    expect(after.documents[0]?.lineIds).toEqual(before.documents[0]?.lineIds);
    expect(after.lines.filter((line) => line.documentId === documentId)).toEqual(previousLines);
  });

  test("ne remplace pas une décision opérateur prise pendant la relance", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockRejectedValueOnce(new Error("OCR indisponible"));
    const first = await importPdf({ content: Buffer.from("concurrent-retry"), filename: "scan.pdf", source: "upload", useExternalAi: false });
    let releaseExtraction: (value: { method: "embedded-text"; state: "embedded"; text: string }) => void = () => undefined;
    extractPdfText.mockImplementationOnce(() => new Promise((resolve) => { releaseExtraction = resolve; }));

    const retry = retryDocumentFromOriginal(first.document!.id, undefined, { useExternalAi: false });
    await vi.waitFor(() => expect(extractPdfText).toHaveBeenCalledTimes(2));
    await applyLedgerAction({ type: "reject-document", documentId: first.document!.id });
    releaseExtraction({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });

    await expect(retry).resolves.toMatchObject({ status: "not_retryable", document: { status: "rejected" } });
    const ledger = await readLedger();
    expect(ledger.documents).toHaveLength(1);
    expect(ledger.documents[0]?.status).toBe("rejected");
    expect(ledger.lines).toEqual([]);
  });

  test("préserve une décision opérateur pendant un import ordinaire", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValueOnce({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-REVIEW", "Date: 18/09/2026", "Produit ambigu | 1 | carton | carton | 10,00 | 10,00"].join("\n"),
    });
    const reviewed = await importPdf({ content: Buffer.from("review-before-import"), filename: "review.pdf", source: "upload", useExternalAi: false });
    let releaseExtraction: (value: { method: "embedded-text"; state: "embedded"; text: string }) => void = () => undefined;
    extractPdfText.mockImplementationOnce(() => new Promise((resolve) => { releaseExtraction = resolve; }));

    const concurrentImport = importPdf({ content: Buffer.from("concurrent-ordinary-import"), filename: "next.pdf", source: "upload", useExternalAi: false });
    await vi.waitFor(() => expect(extractPdfText).toHaveBeenCalledTimes(2));
    await applyLedgerAction({ type: "reject-document", documentId: reviewed.document!.id });
    releaseExtraction({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-NEXT", "Date: 19/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });
    await concurrentImport;

    const ledger = await readLedger();
    expect(ledger.documents.find((document) => document.id === reviewed.document!.id)?.status).toBe("rejected");
    expect(ledger.documents.some((document) => document.filename === "next.pdf")).toBe(true);
  });

  test("ne remplace pas une décision prise sur une ligne pendant la relance", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValueOnce({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Produit ambigu | 1 | carton | carton | 10,00 | 10,00"].join("\n"),
    });
    const first = await importPdf({ content: Buffer.from("concurrent-line-review"), filename: "scan.pdf", source: "upload", useExternalAi: false });
    const line = (await readLedger()).lines.find((candidate) => candidate.documentId === first.document!.id)!;
    let releaseExtraction: (value: { method: "embedded-text"; state: "embedded"; text: string }) => void = () => undefined;
    extractPdfText.mockImplementationOnce(() => new Promise((resolve) => { releaseExtraction = resolve; }));

    const retry = retryDocumentFromOriginal(first.document!.id, undefined, { useExternalAi: false });
    await vi.waitFor(() => expect(extractPdfText).toHaveBeenCalledTimes(2));
    await applyLedgerAction({ type: "reject-line", lineId: line.id });
    releaseExtraction({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });

    await expect(retry).resolves.toMatchObject({ status: "not_retryable" });
    const ledger = await readLedger();
    expect(ledger.lines.find((candidate) => candidate.id === line.id)?.status).toBe("rejected");
  });

  test("poursuit la relance malgré un rattachement catalogue concurrent", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const text = [
      "Fournisseur: Ferme Exemple",
      "Facture: FAC-CONCURRENT-MATCH",
      "Date: 18/09/2026",
      "Serviette papier | 2 | carton | carton | 20,00 | 40,00",
    ].join("\n");
    extractPdfText.mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text });
    const imported = await importPdf({ content: Buffer.from("concurrent-match-retry"), filename: "scan.pdf", source: "upload", useExternalAi: false });
    const catalogue = await applyLedgerAction({ type: "create-product", name: "Serviette papier", unit: "piece" });
    const product = catalogue.products.find((candidate) => candidate.name === "Serviette papier")!;

    let releaseExtraction: (value: { method: "embedded-text"; state: "embedded"; text: string }) => void = () => undefined;
    extractPdfText.mockImplementationOnce(() => new Promise((resolve) => { releaseExtraction = resolve; }));

    const retry = retryDocumentFromOriginal(imported.document!.id, undefined, { useExternalAi: false });
    await vi.waitFor(() => expect(extractPdfText).toHaveBeenCalledTimes(2));
    const summary = await matchEstablishmentLedger(undefined, {
      matchProduct: async () => ({ productId: product.id, evidence: { provider: "typesafe", confidence: 0.9 } }),
    });
    releaseExtraction({ method: "embedded-text", state: "embedded", text });

    await expect(retry).resolves.toMatchObject({ status: "retried" });
    expect(summary.matched).toBeGreaterThan(0);
    const ledger = await readLedger();
    expect(ledger.documents.filter((document) => document.id === imported.document!.id)).toHaveLength(1);
    expect(ledger.lines.filter((candidate) => candidate.documentId === imported.document!.id)).toHaveLength(1);
  });

  test.each([
    ["totalHT", 40], ["netUnitPrice", 18], ["discountAmount", 4],
    ["discountPercent", 10], ["lineNet", 36], ["normalizedQuantity", 2],
  ] as const)("ne remplace pas une correction de %s dont le statut ne change pas", async (field, value) => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    const text = [
      "Fournisseur: Ferme Exemple",
      "Facture: FAC-CONCURRENT-PRICE",
      "Date: 18/09/2026",
      "Serviette papier | 2 | carton | carton | 20,00 | 40,00",
    ].join("\n");
    extractPdfText.mockResolvedValueOnce({ method: "embedded-text", state: "embedded", text });
    const imported = await importPdf({ content: Buffer.from("concurrent-price-retry"), filename: "scan.pdf", source: "upload", useExternalAi: false });
    const line = (await readLedger()).lines.find((candidate) => candidate.documentId === imported.document!.id)!;
    await mutateLedger(undefined, (ledger) => {
      const evidence = ledger.lines.find((candidate) => candidate.id === line.id)!;
      Object.assign(evidence, { reviewReason: "Preuves à corriger : prix ou unité normalisée indisponible.", totalHT: undefined, netUnitPrice: undefined, discountAmount: undefined, discountPercent: undefined, lineNet: undefined, normalizedQuantity: undefined, [field]: value });
      return { result: undefined };
    });
    const before = (await readLedger()).lines.find((candidate) => candidate.id === line.id)!;
    let releaseExtraction: (value: { method: "embedded-text"; state: "embedded"; text: string }) => void = () => undefined;
    extractPdfText.mockImplementationOnce(() => new Promise((resolve) => { releaseExtraction = resolve; }));

    const retry = retryDocumentFromOriginal(imported.document!.id, undefined, { useExternalAi: false });
    await vi.waitFor(() => expect(extractPdfText).toHaveBeenCalledTimes(2));
    await applyLedgerAction({ type: "approve-line", lineId: line.id, unitPriceHT: before.unitPriceHT });
    const corrected = (await readLedger()).lines.find((candidate) => candidate.id === line.id)!;
    expect(corrected).toMatchObject({ status: before.status, reviewReason: before.reviewReason, unitPriceHT: before.unitPriceHT });
    expect(before[field]).toBe(value);
    expect(corrected[field]).toBeUndefined();
    releaseExtraction({ method: "embedded-text", state: "embedded", text });

    await expect(retry).resolves.toMatchObject({ status: "not_retryable" });
    const ledger = await readLedger();
    expect(ledger.lines.find((candidate) => candidate.id === line.id)).toEqual(corrected);
  });

  test("signale comme réessayable une relance supplantée qui laisse le document en échec", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockRejectedValueOnce(new Error("première panne"));
    const content = Buffer.from("superseded-failure");
    const first = await importPdf({ content, filename: "scan.pdf", source: "mailbox", useExternalAi: false });
    expect(first.document?.status).toBe("failed");

    const pending: Array<(error: Error) => void> = [];
    extractPdfText.mockImplementation(() => new Promise((_resolve, reject) => { pending.push(reject); }));

    const retryA = importPdf({ content, filename: "scan.pdf", source: "mailbox", useExternalAi: false, retryFailedDocument: true });
    const retryB = importPdf({ content, filename: "scan.pdf", source: "mailbox", useExternalAi: false, retryFailedDocument: true });
    await vi.waitFor(() => expect(pending).toHaveLength(2));
    pending[0]!(new Error("panne A"));
    pending[1]!(new Error("panne B"));
    const results = await Promise.all([retryA, retryB]);

    expect(results.filter((result) => result.status === "imported")).toHaveLength(1);
    expect(results.filter((result) => result.status === "duplicate")).toEqual([
      expect.objectContaining({ retryableFailure: true, document: expect.objectContaining({ status: "failed" }) }),
    ]);
    expect((await readLedger()).documents).toHaveLength(1);
  });

  test("refuse la relance d'un document inconnu ou déjà traité", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });
    const imported = await importPdf({ content: Buffer.from("already-accepted"), filename: "facture.pdf", source: "upload", useExternalAi: false });

    await expect(retryDocumentFromOriginal("document-inconnu", undefined, { useExternalAi: false })).resolves.toEqual({ status: "not_found" });
    const refused = await retryDocumentFromOriginal(imported.document?.id as string, undefined, { useExternalAi: false });
    expect(refused.status).toBe("not_retryable");
    expect(extractPdfText).toHaveBeenCalledTimes(1);
  });

  test("rejoue un document en échec lors d'un réimport automatique", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockRejectedValueOnce(new Error("OCR indisponible"));
    const content = Buffer.from("gmail-retry-pdf");
    const first = await importPdf({ content, filename: "scan.pdf", source: "mailbox", useExternalAi: false });
    expect(first.document?.status).toBe("failed");

    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 2 | 1 kg | kg | 10,00 | 20,00"].join("\n"),
    });
    const second = await importPdf({ content, filename: "scan.pdf", source: "mailbox", useExternalAi: false, retryFailedDocument: true });
    expect(second.status).toBe("imported");
    expect(second.document?.id).toBe(first.document?.id);
    const ledger = await readLedger();
    expect(ledger.documents).toHaveLength(1);
    expect(ledger.lines.filter((line) => line.documentId === first.document?.id)).toHaveLength(1);
  });

  test("ne reprocesse pas un document déjà accepté lors d'un réimport automatique", async () => {
    storage = await mkdtemp(path.join(os.tmpdir(), "invoice-tracker-test-"));
    process.env.INVOICE_TRACKER_STORAGE = storage;
    extractPdfText.mockResolvedValue({
      method: "embedded-text",
      state: "embedded",
      text: ["Fournisseur: Ferme Exemple", "Facture: FAC-42", "Date: 18/09/2026", "Farine T65 | 1 | 1 kg | kg | 10,00 | 10,00"].join("\n"),
    });
    const content = Buffer.from("accepted-pdf");
    await importPdf({ content, filename: "facture.pdf", source: "mailbox", useExternalAi: false });
    extractPdfText.mockClear();

    const again = await importPdf({ content, filename: "facture.pdf", source: "mailbox", useExternalAi: false, retryFailedDocument: true });
    expect(again.status).toBe("duplicate");
    expect(extractPdfText).not.toHaveBeenCalled();
  });
});
