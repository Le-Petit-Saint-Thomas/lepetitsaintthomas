import { describe, expect, test } from "vitest";
import { createSeedLedger } from "./fixtures";
import { publicLedger } from "./public-ledger";

describe("projection publique du ledger", () => {
  test("retire les métadonnées mailbox et le texte source", () => {
    const ledger = createSeedLedger();
    ledger.documents[1]!.sourceFrom = "Supplier <private@example.test>";
    ledger.documents[1]!.sourceSubject = "Private subject";
    ledger.documents[1]!.reference = "FAC-PRIVATE-42";
    ledger.documents[1]!.retryAttemptId = "retry-private-generation";
    ledger.lines[0]!.evidence.text = "Private raw line";
    ledger.imports.push({
      id: "import-private",
      source: "mailbox",
      startedAt: "2026-01-01T00:00:00.000Z",
      processedMessages: 7,
      discoveredDocuments: 1,
      importedDocuments: 1,
      duplicateDocuments: 0,
      failures: ["/private/mailbox/private.pdf: raw failure"],
      resumeCursor: { mailboxPath: "/private/mailbox", ordinal: 7, byteOffset: 42 },
    });

    const projected = publicLedger(ledger);
    expect(projected.documents[1]).not.toHaveProperty("sourceFrom");
    expect(projected.documents[1]).not.toHaveProperty("sourceSubject");
    expect(projected.documents[1]).not.toHaveProperty("reference");
    expect(projected.documents[1]).not.toHaveProperty("retryAttemptId");
    expect(projected.documents[1]?.filename).toMatch(/^document-/);
    expect(projected.lines[0]?.evidence.text).toBe("");
    expect(projected.lines[0]?.originalDescription).toBe("Farine T65");
    expect(projected.imports[0]?.failures).toEqual(["Échec d'import enregistré localement."]);
    expect(projected.imports[0]?.resumeCursor).toEqual({ mailboxPath: "selected-mailbox", ordinal: 7, byteOffset: 42 });
  });

  test("retire les fixtures de démonstration dès qu'un vrai document est présent", () => {
    const ledger = createSeedLedger();
    ledger.demo = false;
    ledger.documents.push({
      id: "doc-1789890009089-e715a33c",
      contentHash: "real-hash",
      filename: "facture-reelle.pdf",
      storagePath: "r2:invoice-docs/real-hash.pdf",
      source: "mailbox",
      kind: "invoice",
      status: "review",
      lineIds: [],
      importedAt: "2026-09-20T00:00:00.000Z",
    });
    ledger.products.push({
      id: "product-79e5df66-a0fc-418a-97e1-8f30a58b1236",
      name: "tomate",
      unit: "kg",
      aliases: [],
      createdAt: "2026-09-20T00:00:00.000Z",
    });

    const projected = publicLedger(ledger);
    expect(projected.documents.map((document) => document.id)).toEqual(["doc-1789890009089-e715a33c"]);
    expect(projected.documents[0]?.storagePath).toBe("");
    expect(projected.documents[0]?.originalAvailable).toBe(true);
    expect(projected.products.map((product) => product.id)).toEqual(["product-79e5df66-a0fc-418a-97e1-8f30a58b1236"]);
    expect(projected.lines.some((line) => line.id.startsWith("line-synthetic-"))).toBe(false);
    expect(projected.demo).toBe(false);
  });

  test("conserve les exemples sur un ledger de démonstration sans import réel", () => {
    const projected = publicLedger(createSeedLedger());
    expect(projected.documents.map((document) => document.id)).toEqual([
      "document-synthetic-001",
      "document-synthetic-002",
    ]);
  });

  test("projette l'absence d'original sans révéler son locator", () => {
    const ledger = createSeedLedger();
    ledger.documents[0]!.storagePath = "";
    const projected = publicLedger(ledger);

    expect(projected.documents[0]?.originalAvailable).toBe(false);
    expect(projected.documents[0]?.storagePath).toBe("");
    expect(projected.documents[1]?.originalAvailable).toBe(true);
    expect(projected.documents[1]?.storagePath).toBe("");
  });

  test("masque un fournisseur OCR invraisemblable", () => {
    const ledger = createSeedLedger();
    ledger.documents[0]!.supplier = "se réserve expressément la propriété des marchandises livrées jusqu'au paiement intégral du prix de";
    const projected = publicLedger(ledger);
    expect(projected.documents[0]?.supplier).toBeUndefined();
  });

  test("conserve le libellé de ligne pour la revue, pas un placeholder", () => {
    const ledger = createSeedLedger();
    ledger.lines[2]!.productId = undefined;
    ledger.lines[2]!.originalDescription = "Tomate grappe 6 kg";
    const projected = publicLedger(ledger);
    expect(projected.lines[2]?.originalDescription).toBe("Tomate grappe 6 kg");
    expect(projected.lines[2]?.originalDescription).not.toBe("Ligne à vérifier");
  });
});
