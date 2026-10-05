import { describe, expect, test } from "vitest";
import { classifyDocument, normalizeIssuer, parseDate, parseInvoiceText, parsePackaging } from "./parser";

describe("parseur de factures", () => {
  test("rejette un émetteur qui n'est pas un nom de fournisseur", () => {
    expect(normalizeIssuer("Ferme Exemple")).toBe("Ferme Exemple");
    expect(normalizeIssuer("GAEC La Ferme des Loriots")).toBe("GAEC La Ferme des Loriots");
    expect(
      normalizeIssuer("se réserve expressément la propriété des marchandises livrées jusqu'au paiement intégral du prix de"),
    ).toBeUndefined();
    expect(normalizeIssuer("S DE OCTOBRE 2025 À AOÛT 2026")).toBeUndefined();
    expect(normalizeIssuer("FR00000000000 N° identification acquéreur :")).toBeUndefined();
    expect(normalizeIssuer("s une version mise à jour")).toBeUndefined();
    expect(normalizeIssuer("impose le")).toBeUndefined();
    expect(normalizeIssuer("s débiteurs 94 94")).toBeUndefined();
    expect(normalizeIssuer("de signature: Sélection d’une signature : Style présélectionné")).toBeUndefined();
  });

  test("préserve la remise et normalise une ligne par kilogramme", () => {
    const parsed = parseInvoiceText(
      [
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-42",
        "Date: 18/09/2026",
        "Farine T65 | 10 | 1 kg | kg | 12,50 | 112,50 | remise 10%",
      ].join("\n"),
      { id: "document-test", extractionMethod: "embedded-text" }
    );
    expect(parsed.kind).toBe("invoice");
    expect(parsed.supplier).toBe("Ferme Exemple");
    expect(parsed.invoiceDate).toBe("2026-09-18");
    expect(parsed.lines[0]).toMatchObject({ discountPercent: 10, totalHT: 112.5, normalizedUnit: "kg", normalizedUnitPriceHT: 11.25, status: "confirmed" });
  });

  test("extrait la référence malgré un en-tête FACTURE isolé", () => {
    const parsed = parseInvoiceText(
      [
        "FACTURE",
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-42",
        "Date: 18/09/2026",
        "Farine T65 | 10 | 1 kg | kg | 1,25 | 12,50",
        "Total HT: 12,50",
      ].join("\n"),
      { id: "document-test", extractionMethod: "embedded-text" }
    );
    expect(parsed.kind).toBe("invoice");
    expect(parsed.supplier).toBe("Ferme Exemple");
    expect(parsed.reference).toBe("FAC-42");
    expect(parsed.referenceValid).toBe(true);
  });

  test("route un devis et un emballage ambigu vers la revue", () => {
    expect(classifyDocument("DEVIS valable 30 jours")).toBe("quote");
    const parsed = parseInvoiceText("Facture\nServiette | 2 | carton | carton | 20,00 | 40,00", { id: "document-test" });
    expect(parsed.documentStatus).toBe("review");
    expect(parsed.lines[0].normalizedUnitPriceHT).toBeUndefined();
    expect(parsed.lines[0].reviewReason).toContain("Conditionnement");
  });

  test("ne confond pas le verbe avoir avec un avoir", () => {
    expect(classifyDocument("Facture fournisseur\nCette offre vaudra commande ferme.\nFarine | 2 | 1 kg | kg | 4,00 | 8,00")).toBe("invoice");
    expect(classifyDocument("AVOIR fournisseur\nFarine | 2 | 1 kg | kg | 4,00 | 8,00")).toBe("credit_note");
  });

  test("distingue les pièces qui ne créent jamais un achat", () => {
    expect(classifyDocument("BON DE LIVRAISON\nPommes | 2 | 1 kg | kg | 3,00 | 6,00")).toBe("delivery_note");
    expect(classifyDocument("MERCURIALE\nPommes | 1 | 1 kg | kg | 3,00 | 3,00")).toBe("price_list");
    expect(classifyDocument("LETTRE DE RELANCE\nFacture FAC-42 : 30,00 €")).toBe("dunning");
    expect(classifyDocument("Votre facture est disponible en ligne : consultez le portail.")).toBe("invoice_notice");
    expect(classifyDocument("DEVIS\nFarine | 2 | 1 kg | kg | 4,00 | 8,00")).toBe("quote");
    expect(classifyDocument("DUPLICATA FACTURE\nFarine | 2 | 1 kg | kg | 4,00 | 8,00")).toBe("invoice");
  });

  test("rejette les dates impossibles et choisit une date métier valide", () => {
    expect(parseDate("SIRET 12345678901234 / référence 31/19/2098\nDate de facture : 18 septembre 2026")).toBe("2026-09-18");
    expect(parseDate("Date de facture : 31/02/2026")).toBeUndefined();
    expect(parseDate("Date : 01/05/2026\nÉchéance : 01/06/2026")).toBe("2026-05-01");
  });

  test("normalise les conditionnements réels sans deviner un carton", () => {
    expect(parsePackaging("6 x 75 cl")).toMatchObject({ packSizeValue: 4.5, packSizeUnit: "L" });
    expect(parsePackaging("x 6 · bouteille 1 kg")).toMatchObject({ packSizeValue: 6, packSizeUnit: "kg" });
    expect(parsePackaging("colis de 6 · 250 g")).toMatchObject({ packSizeValue: 1.5, packSizeUnit: "kg" });
    expect(parsePackaging("prix 4,20 €/kg")).toMatchObject({ packSizeValue: 1, packSizeUnit: "kg" });
    expect(parsePackaging("produit PAS MOINS DE 5 KG").packSizeValue).toBeUndefined();
    expect(parsePackaging("carton · conditionnement à confirmer").packSizeValue).toBeUndefined();
  });

  test("isole une ligne mal formée et conserve les lignes valides", () => {
    const parsed = parseInvoiceText([
      "Fournisseur: Ferme Exemple",
      "Facture: FAC-43",
      "Date: 18/09/2026",
      "Farine | 2 | 1 kg | kg | 4,00 | 8,00",
      "Fromage | 4 | kg",
      "Huile | 3 | 1 L | L | 5,00 | 15,00",
    ].join("\n"), { id: "document-test" });
    expect(parsed.lines).toHaveLength(3);
    expect(parsed.lines[0]?.status).toBe("confirmed");
    expect(parsed.lines[1]?.status).toBe("failed");
    expect(parsed.lines[2]?.status).toBe("confirmed");
  });

  test("ne confirme pas une ligne dont le total imprimé est incohérent", () => {
    const parsed = parseInvoiceText([
      "Fournisseur: Ferme Exemple",
      "Facture: FAC-44",
      "Date: 18/09/2026",
      "Farine | 2 | 1 kg | kg | 4,00 | 9,00",
    ].join("\n"), { id: "document-test" });
    expect(parsed.reconciliationFailures).toContain("line_reconciliation_failed");
    expect(parsed.lines[0]).toMatchObject({ status: "review", reviewReason: "line_reconciliation_failed" });
  });

  test("préfère le prix net, conserve les décimales et exclut les frais", () => {
    const parsed = parseInvoiceText([
      "Fournisseur: Ferme Exemple",
      "Facture: FAC-45",
      "Date: 18/09/2026",
      "Poulet | 10 | 1 kg | kg | PU brut 10,000 | PU net 8,000 | remise 20% | 80,000",
      "Transport | 1 | 1 kg | kg | 5,000 | 5,000",
    ].join("\n"), { id: "document-test" });
    expect(parsed.lines[0]).toMatchObject({ grossUnitPrice: 10, netUnitPrice: 8, normalizedUnitPriceHT: 8, status: "confirmed" });
    expect(parsed.lines[1]).toMatchObject({ feeKind: "transport", excludedFromValuation: true, status: "review" });
  });

  test("classe tarif, catalogue, grand livre, CA3, RIB et accusé avant toute ligne d'achat", () => {
    expect(classifyDocument("CATALOGUE FARINES 2026\nFarine T65 25 kg 3,20 5,5%\nFarine T80 25 kg 2,90 5,5%")).toBe("price_list");
    expect(classifyDocument("TARIF CHR 2026\nCognac VS 70 cl 18,00 22,00")).toBe("price_list");
    expect(classifyDocument("GRAND LIVRE\nCompte 401 Fournisseurs 12 345,67")).toBe("irrelevant");
    expect(classifyDocument("CA3\nTVA collectée 1 200,00\nTVA déductible 800,00")).toBe("tax_admin");
    expect(classifyDocument("RIB\nIBAN FR76 3000 6000 0112 3456 7890 189\nBIC AGRIFRPP")).toBe("irrelevant");
    expect(classifyDocument("ACCUSÉ DE RÉCEPTION\nCommande CMD-12\nLait 1 L | 12 | 1 L | L | 0,80 | 9,60")).toBe("order");
    expect(classifyDocument("DEVIS\nRéfection tableau électrique | 1 | 1 | piece | 1200,00 | 1200,00")).toBe("quote");
  });

  test("un catalogue minoterie ne confirme jamais un taux de TVA comme prix HT", () => {
    const parsed = parseInvoiceText(
      [
        "CATALOGUE FARINES 2026",
        "SAS MOULIN FICTIF",
        "Farine T65 bio 25 kg 3,20 5,5%",
        "Farine T80 25 kg 2,90 5,5%",
      ].join("\n"),
      { id: "document-mill-tarif" },
    );
    expect(parsed.kind).toBe("price_list");
    expect(parsed.lines).toEqual([]);
    expect(parsed.documentStatus).toBe("review");
    expect(parsed.lines.every((line) => line.status !== "confirmed")).toBe(true);
  });

  test("lit l'émetteur en en-tête SAS/GAEC et ignore le bloc client", () => {
    const parsed = parseInvoiceText(
      [
        "SAS FERME DES LORIOTS",
        "12 route des Vignes",
        "44100 NANTES",
        "FACTURE n° FAC-LL-18",
        "Date de facture : 18/09/2026",
        "Client : Restaurant Exemple",
        "3 rue de la Mairie",
        "Carottes | 5 | 1 kg | kg | 1,20 | 6,00",
        "Total HT: 6,00",
      ].join("\n"),
      { id: "document-letterhead" },
    );
    expect(parsed.kind).toBe("invoice");
    expect(parsed.supplier).toBe("SAS FERME DES LORIOTS");
    expect(parsed.issuerValid).toBe(true);
    expect(parsed.invoiceDate).toBe("2026-09-18");
    expect(parsed.lines[0]).toMatchObject({ status: "confirmed", totalHT: 6, quantity: 5 });
  });

  test("le champ fournisseur étiqueté l'emporte sur l'en-tête", () => {
    const parsed = parseInvoiceText(
      [
        "SAS AUTRE RAISON SOCIALE",
        "FACTURE",
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-LAB-1",
        "Date de facture : 18/09/2026",
        "Farine T65 | 2 | 1 kg | kg | 4,00 | 8,00",
        "Total HT: 8,00",
      ].join("\n"),
      { id: "document-labelled-issuer" },
    );
    expect(parsed.supplier).toBe("Ferme Exemple");
  });

  test("une facture maraîchère garde la date de facture malgré échéance, livraison et loi 1980", () => {
    const parsed = parseInvoiceText(
      [
        "FACTURE",
        "SAS MARAICHER EXEMPLE",
        "Facture: FAC-MAR-4",
        "Date de facture : 04/06/2026",
        "Date de livraison : 05/06/2026",
        "Échéance : 04/07/2026",
        "loi 80.335 du 12 Mai 1980",
        "Tomate grappe | 2 | 1 kg | kg | 3,00 | 6,00",
        "Total HT: 6,00",
      ].join("\n"),
      { id: "document-multi-date" },
    );
    expect(parsed.kind).toBe("invoice");
    expect(parsed.invoiceDate).toBe("2026-06-04");
    expect(parsed.dateAmbiguous).toBe(false);
    expect(parsed.supplier).toMatch(/MARAICHER EXEMPLE/i);
    expect(parsed.lines[0]?.status).toBe("confirmed");
  });

  test("ne retient pas une date-jeton 2068/2083 sans libellé de facture", () => {
    expect(parseDate("Cognac VS 70 cl 2083-45-05 18,00")).toBeUndefined();
    expect(parseDate("Livraison 51/02/2068\nPoulet 37,996 kg 402,76")).toBeUndefined();
    expect(parseDate("Date de facture : 18/09/2026\nÉchéance : 18/10/2026")).toBe("2026-09-18");
  });

  test("un millésime vinicole n'est pas une quantité et un % n'est pas un HT", () => {
    const vintage = parseInvoiceText(
      [
        "FACTURE",
        "SAS CAVE EXEMPLE",
        "Facture: FAC-VIN-1",
        "Date de facture : 12/03/2026",
        "Chinon rouge 2018 | 6 | 1 | piece | 8,50 | 51,00",
        "Total HT: 51,00",
      ].join("\n"),
      { id: "document-vintage" },
    );
    expect(vintage.lines[0]).toMatchObject({ quantity: 6, unitPriceHT: 8.5, totalHT: 51, status: "confirmed" });
    expect(vintage.invoiceDate).toBe("2026-03-12");

    const vatLine = parseInvoiceText(
      [
        "FACTURE",
        "Fournisseur: Moulin Fictif",
        "Facture: FAC-VAT-1",
        "Date: 18/09/2026",
        "Farine T65 25 kg 3,20 5,5%",
        "Total HT: 80,00",
        "TVA: 4,40",
        "Total TTC: 84,40",
      ].join("\n"),
      { id: "document-vat-percent" },
    );
    expect(vatLine.kind).toBe("invoice");
    expect(vatLine.lines.every((line) => line.totalHT !== 5.5 && line.unitPriceHT !== 5.5)).toBe(true);
    expect(vatLine.lines.every((line) => line.status !== "confirmed" || line.totalHT !== 5.5)).toBe(true);
  });

  test("conditionne carton 6×75cl, x4 KG et sac 10 kg pour confirmer ou revoir correctement", () => {
    expect(parsePackaging("carton 6×75cl")).toMatchObject({ packSizeValue: 4.5, packSizeUnit: "L", printedUnit: "carton" });
    expect(parsePackaging("x4 KG")).toMatchObject({ packSizeValue: 4, packSizeUnit: "kg", printedUnit: "unknown" });
    expect(parsePackaging("sac 10 kg")).toMatchObject({ packSizeValue: 10, packSizeUnit: "kg", printedUnit: "sac" });

    const wine = parseInvoiceText(
      [
        "FACTURE",
        "SAS DOMAINE EXEMPLE",
        "Facture: FAC-CARTON-1",
        "Date de facture : 12/03/2026",
        "Chinon rouge carton 6×75cl | 3 | carton | carton | 45,00 | 135,00",
        "Total HT: 135,00",
      ].join("\n"),
      { id: "document-pack-wine" },
    );
    expect(wine.lines[0]).toMatchObject({
      quantity: 3,
      printedUnit: "carton",
      packSizeValue: 4.5,
      packSizeUnit: "L",
      normalizedUnit: "L",
      normalizedQuantity: 13.5,
      normalizedUnitPriceHT: 10,
      status: "confirmed",
    });

    const produce = parseInvoiceText(
      [
        "FACTURE",
        "SAS MARAICHER EXEMPLE",
        "Facture: FAC-X4-1",
        "Date de facture : 04/06/2026",
        "Tomate grappe x4 KG 2 6,00 12,00",
        "Total HT: 12,00",
      ].join("\n"),
      { id: "document-pack-x4" },
    );
    expect(produce.lines[0]).toMatchObject({
      quantity: 2,
      packSizeValue: 4,
      packSizeUnit: "kg",
      normalizedUnit: "kg",
      normalizedQuantity: 8,
      normalizedUnitPriceHT: 1.5,
      status: "confirmed",
    });
  });

  test("un liasse comptable trop longue n'émet aucune ligne d'achat", () => {
    const pages = Array.from({ length: 12 }, (_, index) => `Page ${index + 1} / 12\nCompte 401 ${index + 1},00`).join("\f");
    const parsed = parseInvoiceText(`GRAND LIVRE\n${pages}`, { id: "document-grand-livre" });
    expect(parsed.kind).toBe("irrelevant");
    expect(parsed.lines).toEqual([]);
    expect(parsed.documentStatus).toBe("rejected");

    const oversizedInvoice = parseInvoiceText(
      `FACTURE n° FAC-LONG\nFournisseur: Ferme Exemple\nDate de facture : 18/09/2026\n${"A".repeat(100_001)}\nFarine T65 | 1 | 1 kg | kg | 1,25 | 1,25`,
      { id: "document-too-long" },
    );
    expect(oversizedInvoice.kind).toBe("invoice");
    expect(oversizedInvoice.lines).toEqual([]);
    expect(oversizedInvoice.documentStatus).toBe("review");
    expect(oversizedInvoice.documentReason).toMatch(/volumineux/i);
  });

  test("une facture simple reste confirmée de bout en bout", () => {
    const parsed = parseInvoiceText(
      [
        "FACTURE",
        "Fournisseur: Ferme Exemple",
        "Facture: FAC-OK-1",
        "Date de facture : 18/09/2026",
        "Farine T65 | 10 | 1 kg | kg | 1,25 | 12,50",
        "Total HT: 12,50",
        "TVA: 0,69",
        "Total TTC: 13,19",
      ].join("\n"),
      { id: "document-simple-ok" },
    );
    expect(parsed.kind).toBe("invoice");
    expect(parsed.documentStatus).toBe("confirmed");
    expect(parsed.supplier).toBe("Ferme Exemple");
    expect(parsed.invoiceDate).toBe("2026-09-18");
    expect(parsed.lines).toHaveLength(1);
    expect(parsed.lines[0]).toMatchObject({
      quantity: 10,
      unitPriceHT: 1.25,
      totalHT: 12.5,
      normalizedUnit: "kg",
      normalizedUnitPriceHT: 1.25,
      status: "confirmed",
    });
  });
});
