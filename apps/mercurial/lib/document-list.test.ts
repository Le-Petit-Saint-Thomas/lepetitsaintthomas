import { describe, expect, test } from "vitest";
import type { InvoiceDocument } from "./types";
import { DOCUMENTS_PAGE_SIZE, filterDocuments, paginateDocuments } from "./document-list";

function document(overrides: Partial<InvoiceDocument>): InvoiceDocument {
  return {
    id: "document-1",
    contentHash: "hash-1",
    filename: "facture.pdf",
    storagePath: "documents/hash-1.pdf",
    source: "upload",
    kind: "invoice",
    status: "confirmed",
    lineIds: [],
    importedAt: "2026-09-01T09:00:00.000Z",
    ...overrides,
  };
}

describe("filtre des documents", () => {
  const documents = [
    document({ id: "a", filename: "exemple-facture-juin.pdf", supplier: "Maison du Lac" }),
    document({ id: "b", filename: "avoir-août.pdf", supplier: "Comptoir des Saveurs" }),
    document({ id: "c", filename: "releve-septembre.pdf" }),
  ];

  test("une requête vide renvoie tous les documents", () => {
    expect(filterDocuments(documents, "")).toEqual(documents);
    expect(filterDocuments(documents, "   ")).toEqual(documents);
  });

  test("filtre par nom de fichier, sans tenir compte de la casse", () => {
    expect(filterDocuments(documents, "FACTURE-JUIN").map((item) => item.id)).toEqual(["a"]);
  });

  test("filtre par fournisseur, sans tenir compte de la casse", () => {
    expect(filterDocuments(documents, "comptoir").map((item) => item.id)).toEqual(["b"]);
  });

  test("ignore les champs hors nom et fournisseur", () => {
    const withReference = [
      document({ id: "d", filename: "autre.pdf", supplier: "Boulangerie", reference: "FAC-SECRET-99" }),
    ];
    expect(filterDocuments(withReference, "secret")).toEqual([]);
  });
});

describe("pagination des documents", () => {
  const documents = Array.from({ length: 25 }, (_, index) =>
    document({ id: `document-${index + 1}`, filename: `facture-${String(index + 1).padStart(2, "0")}.pdf` })
  );

  test("la taille de page par défaut est 20", () => {
    expect(DOCUMENTS_PAGE_SIZE).toBe(20);
  });

  test("la première page contient 20 documents", () => {
    const page = paginateDocuments(documents, 1);
    expect(page.items.map((item) => item.id)).toEqual(documents.slice(0, 20).map((item) => item.id));
    expect(page.page).toBe(1);
    expect(page.pageCount).toBe(2);
    expect(page.total).toBe(25);
  });

  test("la page suivante contient le reste", () => {
    const page = paginateDocuments(documents, 2);
    expect(page.items.map((item) => item.id)).toEqual(["document-21", "document-22", "document-23", "document-24", "document-25"]);
    expect(page.page).toBe(2);
  });

  test("borne la page dans l'intervalle disponible", () => {
    expect(paginateDocuments(documents, 0).page).toBe(1);
    expect(paginateDocuments(documents, 99).page).toBe(2);
  });

  test("une liste vide reste sur une seule page", () => {
    const page = paginateDocuments([], 3);
    expect(page.items).toEqual([]);
    expect(page.page).toBe(1);
    expect(page.pageCount).toBe(1);
    expect(page.total).toBe(0);
  });
});
