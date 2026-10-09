import { describe, expect, it } from "vitest";
import type { AssessmentIdentity, ExtractedInvoice, VisualPartyReview } from "../contracts";
import { printed, syntheticInvoice, syntheticLine } from "../test-fixtures/mercurial";
import { visualBillingCorroboration } from "./visual-billing";

// Entirely synthetic identity and observations; the complete layout retains each source role.
const identity: AssessmentIdentity = {
  buyerNames: ["Restaurant synthétique"],
  buyerTaxIds: ["FR00987654321"],
  buyerPostalIdentities: [
    {
      version: "synthetic-v1",
      sourceUrl: "https://example.org/registry",
      buyerNames: ["Restaurant synthétique"],
      addressLines: ["12 rue des Tests", "75001 Ville Exemple"],
      countryNames: ["FRANCE"],
      legalIds: [{ kind: "fr_vat", value: "FR00987654321" }],
    },
  ],
};
const native = [
  "Page 1 / 1",
  "FACTURE N° SYN-2026-001 - DATE : 01/09/2026",
  "SAS FOURNISSEUR SYNTHETIQUE",
  "2 LIEU SYNTHETIQUE",
  "44000 VILLE EXEMPLE - FRANCE",
  "Facturé à",
  "Tel : 01 23 45 67 89",
  "Restaurant synthétique",
  "Fax : 01 98 76 54 32",
  "12 rue des Tests",
  "Email : sales@supplier.example",
  "75001 Ville Exemple",
  "N° Siret : 12345678900001",
  "FRANCE",
  "TVA : FR00123456789",
  "N° TVA intracommunautaire : FR00987654321",
  "Livré à",
  "Restaurant synthétique",
  "12 rue des Tests",
  "75001 Ville Exemple",
  "FRANCE",
  "NB | POIDS | NB DE | PRIX | C MONTANT",
  "DESIGNATION DE L'ARTICLE",
  "COLIS | NET | PIECES | UNITE | UNITAIRE | T | HT",
  "BL n° 123456 Exp. le 01/09/2026 Client SYNTHETIQUE Transporteur Non renseigné Départ",
  "Légume synthétique FRANCE . x1 KG | 1 | 1,00 | 1 | K | 3,250 2 | 3,25",
  "Certifié GLOBALG.A.P. GGN : 0000000000000 / Exploitation certifiée HVE niveau 3",
  "Autre légume FRANCE Calibre X Plateau Bois 30x20x10 x6 KG | 1 | 6,00 | 6 | K | 4,000 2 | 24,00",
  "Certifié GLOBALG.A.P. GGN : 0000000000000 / Exploitation certifiée HVE niveau 3",
  "C: colis / P: pièce / K: kilo / Pa: palette",
  "Mode de règlement : VIREMENT 30J DECADE / DATE LIVRAISON",
  "TOTAL COLIS | 2 | TOTAL MONTANT BRUT | 27,25 EUR",
  "Date d'échéance : | 30/09/2026 | TOTAL POIDS NET | 7.00 | TOTAL REMISE PIED 0% | 0,00 EUR",
  "DETAIL TVA | Base",
  "CC Banque Synthétique",
  "COMMISSION 0% | 27.25 | 0,00 EUR",
  "BASE | % | TVA",
  "RIB : 12345678901234567890123",
  "27,25 | 5,50% | 1,50 | TOTAL HT",
  "27,25 EUR",
  "IBAN : FR76 1234 5678 9012 3456 7890 123",
  "TOTAL TVA | 1,50 EUR",
  "SWIFT : SYNHFRPP123 | TOTAL CONSIGNE | 0,00 EUR",
  "NET A PAYER | 28,75 EUR",
  "CONDITIONS GENERALES DE VENTE :",
  "Conformément aux dispositions de la loi N°80-335 du 12-05-80, les marchandises vendues demeurent propriété du vendeur jusqu’au paiement intégral du prix. En cas de retard de paiement, des",
  "pénalités seront calculées sur la base de 3 fois le taux d’intérêt légal (C.com. art L 441-6, al.12 modifié par la loi du 4-8-2008). Versement d’une indemnité de 40€ pour frais de recouvrement (Loi",
  "2012-387 du 22-3-2012).",
  "Pas d’escompte. Tous les litiges sont exclusivement du ressort du Tribunal de Commerce de Ville Fictive.",
  "En application de l’accord interprofessionnel Interfel du 6 juillet 2022, l’utilisation des palettes autres que celles visées à l’article IV de cet accord sera facturé au client selon les modalités suivantes :",
  "5.10 €/palette.",
  "La SAS Fournisseur Synthetique est certifiée GLOBALG.A.P. COC 0000000000000",
].join("\n");
const panels = [
  {
    id: "logo",
    roleHypothesis: "issuer",
    lines: ["FOURNISSEUR SYNTHETIQUE"],
  },
  {
    id: "issuer-identity",
    roleHypothesis: "issuer",
    lines: [
      "SAS FOURNISSEUR SYNTHETIQUE",
      "2 LIEU SYNTHETIQUE",
      "44000 VILLE EXEMPLE - FRANCE",
      "Tel : 01 23 45 67 89",
      "Fax : 01 98 76 54 32",
      "Email : sales@supplier.example",
      "N° Siret : 12345678900001",
      "TVA : FR00123456789",
    ],
  },
  {
    id: "billing-recipient",
    roleHypothesis: "billing_recipient",
    lines: [
      "Facturé à",
      "Restaurant synthétique",
      "12 rue des Tests",
      "75001 Ville Exemple",
      "FRANCE",
    ],
  },
  {
    id: "customer-vat",
    roleHypothesis: "unknown",
    lines: ["N° TVA intracommunautaire : FR00987654321"],
  },
  {
    id: "shipping-recipient",
    roleHypothesis: "shipping",
    lines: [
      "Livré à",
      "Restaurant synthétique",
      "12 rue des Tests",
      "75001 Ville Exemple",
      "FRANCE",
    ],
  },
  {
    id: "payment",
    roleHypothesis: "payment",
    lines: [
      "Mode de règlement : VIREMENT 30J DECADE / DATE LIVRAISON",
      "Date d'échéance : 30/09/2026",
      "CC Banque Synthétique",
      "RIB : 12345678901234567890123",
      "IBAN : FR76 1234 5678 9012 3456 7890 123",
      "SWIFT : SYNHFRPP123",
    ],
  },
  {
    id: "issuer-legal-footer",
    roleHypothesis: "issuer",
    lines: [
      "CONDITIONS GENERALES DE VENTE :",
      "Conformément aux dispositions de la loi N°80-335 du 12-05-80, les marchandises vendues demeurent propriété du vendeur jusqu’au paiement intégral du prix. En cas de retard de paiement, des",
      "pénalités seront calculées sur la base de 3 fois le taux d’intérêt légal (C.com. art L 441-6, al.12 modifié par la loi du 4-8-2008). Versement d’une indemnité de 40€ pour frais de recouvrement (Loi",
      "2012-387 du 22-3-2012).",
      "Pas d’escompte. Tous les litiges sont exclusivement du ressort du Tribunal de Commerce de Ville Fictive.",
      "En application de l’accord interprofessionnel Interfel du 6 juillet 2022, l’utilisation des palettes autres que celles visées à l’article IV de cet accord sera facturé au client selon les modalités suivantes :",
      "5.10 €/palette.",
      "La SAS Fournisseur Synthetique est certifiée GLOBALG.A.P. COC 0000000000000",
    ],
  },
];
function fixture(): ExtractedInvoice {
  const invoice = syntheticInvoice({
    pages: [1],
    buyer: {
      name: printed("Restaurant synthétique"),
      taxId: printed("FR00987654321"),
      address: printed("12 rue des Tests\n75001 Ville Exemple\nFRANCE"),
    },
    seller: {
      name: printed("SAS FOURNISSEUR SYNTHETIQUE"),
      taxId: printed("FR00123456789"),
      address: printed("2 LIEU SYNTHETIQUE, 44000 VILLE EXEMPLE - FRANCE"),
    },
    lines: [
      syntheticLine({
        description: printed("Légume synthétique FRANCE . x1 KG"),
        quantity: printed("1"),
        quantityUnit: printed("kg"),
        unitPrice: printed("3.250"),
        netAmount: printed("3.25"),
        packFactors: [],
        discounts: [],
      }),
      syntheticLine({
        id: "second",
        description: printed("Autre légume FRANCE Calibre X Plateau Bois 30x20x10 x6 KG"),
        quantity: printed("6"),
        quantityUnit: printed("kg"),
        unitPrice: printed("4.000"),
        netAmount: printed("24.00"),
        packFactors: [],
        discounts: [],
      }),
    ],
    totals: { net: printed("27.25"), tax: printed("1.50"), gross: printed("28.75") },
    charges: [],
  });
  invoice.sourceContext = { exclusivePages: [1], nativePages: [{ page: 1, text: native }] };
  const rectangle = { x0: 0.1, y0: 0.1, x1: 0.8, y1: 0.8 };
  invoice.visualPartyReviewRequested = true;
  invoice.visualPartyObservation = {
    version: 1,
    provenance: "visual-model",
    model: "deepseek-v4.1-flash",
    observedAt: "2026-09-01T00:00:00.000Z",
    sourceHash: "a".repeat(64),
    requestHash: "b".repeat(64),
    responseHash: "c".repeat(64),
    images: [{ page: 1, sha256: "d".repeat(64) }],
    complete: true,
    issues: [],
    review: {
      invoiceId: invoice.id,
      documentId: invoice.documentId,
      pages: [1],
      invoiceNumber: "SYN-2026-001",
      frameEvidence: [{ page: 1, rectangle, quote: "FACTURE N° SYN-2026-001 - DATE : 01/09/2026" }],
      panels: panels.map((p) => ({
        ...p,
        page: 1,
        rectangle,
        roleHypothesis: p.roleHypothesis as VisualPartyReview["panels"][number]["roleHypothesis"],
        issues: [],
        lines: p.lines.map((text) => ({ text, tag: "other" as const })),
      })),
      selectedBillingPanelIds: ["billing-recipient"],
      selectedIssuerPanelIds: ["issuer-identity"],
      issues: [],
    },
  };
  return invoice;
}
describe("complete labelled two-column billing ownership", () => {
  it("corroborates the complete native header and retained ancillary panels without rewriting observations", () => {
    const x = fixture();
    const before = JSON.stringify(x);
    expect(visualBillingCorroboration(x, identity)).toEqual({
      supported: true,
      identityVersion: "synthetic-v1",
      reasons: [],
    });
    expect(JSON.stringify(x)).toBe(before);
  });
  it.each([
    "issuer tax",
    "buyer tax",
    "extra buyer",
    "extra issuer",
    "fax suffix",
    "siret suffix",
    "missing shipping",
    "missing table",
    "wrong frame",
    "wrong page",
    "no context",
    "typo",
    "terms appended",
  ])("holds %s", (mode) => {
    const x = fixture();
    let s = x.sourceContext!.nativePages[0]!.text;
    if (mode === "issuer tax") s = s.replace("TVA : FR00123456789", "TVA : FR00123456788");
    if (mode === "buyer tax") s = s.replace("FR00987654321", "FR00987654322");
    if (mode === "extra buyer") s = s.replace("Livré à", "Camille Autre\nLivré à");
    if (mode === "extra issuer") s = s.replace("Facturé à", "Client Autre\nFacturé à");
    if (mode === "fax suffix")
      s = s.replace("Fax : 01 98 76 54 32", "Fax : 01 98 76 54 32 Client Autre");
    if (mode === "siret suffix")
      s = s.replace("N° Siret : 12345678900001", "N° Siret : 12345678900001 | TVA FR00123456789");
    if (mode === "missing shipping") s = s.replace("Livré à\nRestaurant synthétique", "Livré à");
    if (mode === "missing table")
      s = s.replace("COLIS | NET | PIECES | UNITE | UNITAIRE | T | HT", "");
    if (mode === "wrong frame") s = s.replace("SYN-2026-001", "OTHER");
    if (mode === "terms appended") s += "\nFacturé à Client Autre";
    x.sourceContext!.nativePages[0]!.text = s;
    if (mode === "wrong page") x.sourceContext!.nativePages[0]!.page = 2;
    if (mode === "no context") delete x.sourceContext;
    if (mode === "typo")
      x.visualPartyObservation!.review.panels.find(
        (p) => p.id === "issuer-identity",
      )!.lines[1]!.text = "2 LIEU SYNTHEITQUE";
    expect(visualBillingCorroboration(x, identity).supported).toBe(false);
  });
  it.each([
    "Fax : 01 98 76 54 32 Client Autre",
    "Fax : 01 98 76 54 32 | TVA FR00123456789",
    "N° Siret : 12345678900002",
    "N° Siret : 98765432100001",
    "N° Siret : 12345678900001 Autre",
    "N° Siret : 12345678900001; Client Autre",
  ])("holds inconsistent or mixed visual issuer fields: %s", (value) => {
    const x = fixture();
    const p = x.visualPartyObservation!.review.panels.find((p) => p.id === "issuer-identity")!;
    p.lines[value.startsWith("Fax") ? 4 : 6]!.text = value;
    expect(visualBillingCorroboration(x, identity).supported).toBe(false);
  });
  it.each([
    "Bénéficiaire : Société Autre",
    "Factoring : Société Autre",
    "Débiteur : Société Autre",
    "Facturé à Restaurant Autre",
    "IBAN : FR7612345678901234567890123",
    "FACTURE N° OTHER - DATE : 01/09/2026",
  ])("holds appended native and visual terms even when both copies match: %s", (value) => {
    const x = fixture();
    x.sourceContext!.nativePages[0]!.text += "\n" + value;
    x.visualPartyObservation!.review.panels.find((p) => p.id === "issuer-legal-footer")!.lines.push(
      { text: value, tag: "other" },
    );
    expect(visualBillingCorroboration(x, identity).supported).toBe(false);
  });
  it("does not ignore a contrary footer when the visual observation omits it", () => {
    const x = fixture();
    x.sourceContext!.nativePages[0]!.text += "\nBénéficiaire : Société Autre";
    x.visualPartyObservation!.review.panels = x.visualPartyObservation!.review.panels.filter(
      (p) => p.id !== "issuer-legal-footer",
    );
    expect(visualBillingCorroboration(x, identity).supported).toBe(false);
  });
  it.each([
    "wrong panel page",
    "visual only footer suffix",
    "foreign bank",
    "bank qualifier",
    "incomplete context",
    "duplicate native page",
    "foreign invoice after header",
    "foreign legal after header",
    "issuer Siret conflicting same source",
    "omitted native footer",
  ])("keeps whole-source/ancillary veto: %s", (mode) => {
    const x = fixture();
    const p = x.visualPartyObservation!.review.panels;
    if (mode === "wrong panel page") p.find((v) => v.id === "issuer-legal-footer")!.page = 2;
    if (mode === "visual only footer suffix")
      p.find((v) => v.id === "issuer-legal-footer")!.lines[4]!.text += " Client Autre";
    if (mode === "foreign bank")
      p.find((v) => v.id === "payment")!.lines[3]!.text = "RIB : 99999999999999999999999";
    if (mode === "bank qualifier") {
      const old = "CC Banque Synthétique",
        value = old + " bénéficiaire Autre";
      x.sourceContext!.nativePages[0]!.text = x.sourceContext!.nativePages[0]!.text.replace(
        old,
        value,
      );
      p.find((v) => v.id === "payment")!.lines[2]!.text = value;
    }
    if (mode === "incomplete context") x.sourceContext!.exclusivePages = [];
    if (mode === "duplicate native page")
      x.sourceContext!.nativePages.push({ ...x.sourceContext!.nativePages[0]! });
    if (mode === "foreign invoice after header")
      x.sourceContext!.nativePages[0]!.text = x.sourceContext!.nativePages[0]!.text.replace(
        "BL n°",
        "FACTURE N° FOREIGN\nBL n°",
      );
    if (mode === "foreign legal after header")
      x.sourceContext!.nativePages[0]!.text = x.sourceContext!.nativePages[0]!.text.replace(
        "BL n°",
        "Facturé à\nRestaurant synthétique\n12 rue des Tests\n75001 Ville Exemple\nN° TVA intracommunautaire : FR00987654322\nBL n°",
      );
    if (mode === "issuer Siret conflicting same source") {
      x.sourceContext!.nativePages[0]!.text = x.sourceContext!.nativePages[0]!.text.replace(
        "12345678900001",
        "98765432100001",
      );
      p.find((v) => v.id === "issuer-identity")!.lines[6]!.text = "N° Siret : 98765432100001";
    }
    if (mode === "omitted native footer")
      x.sourceContext!.nativePages[0]!.text =
        x.sourceContext!.nativePages[0]!.text.split("CONDITIONS GENERALES")[0]!;
    expect(visualBillingCorroboration(x, identity).supported).toBe(false);
  });

  it.each([
    "N° Siret : 12345678900001 - APE : 4637Z",
    "SIRET : 12345678900001 N° TVA : FR00123456789",
  ])("does not reinterpret an extra issuer legal cell as the single Siret slot: %s", (value) => {
    const x = fixture();
    x.sourceContext!.nativePages[0]!.text = x.sourceContext!.nativePages[0]!.text.replace(
      "N° Siret : 12345678900001",
      value,
    );
    x.visualPartyObservation!.review.panels.find(
      (p) => p.id === "issuer-identity",
    )!.lines[6]!.text = value;
    expect(visualBillingCorroboration(x, identity).supported).toBe(false);
  });
  it("rejects an added beneficiary hidden inside the court location even when copied exactly", () => {
    const x = fixture();
    const old = "Commerce de Ville Fictive.",
      value = "Commerce de Ville Fictive bénéficiaire Autre.";
    x.sourceContext!.nativePages[0]!.text = x.sourceContext!.nativePages[0]!.text.replace(
      old,
      value,
    );
    const row = x.visualPartyObservation!.review.panels.find((p) => p.id === "issuer-legal-footer")!
      .lines[4]!;
    row.text = row.text.replace(old, value);
    expect(visualBillingCorroboration(x, identity).supported).toBe(false);
  });
  it.each([
    "Société Autre\n9 rue Autre\n69000 Ville Autre",
    "Fournisseur : Société Autre\n9 rue Autre\n69000 Ville Autre\nTVA : FR00999999999",
    "Bénéficiaire : Société Autre",
    "Factoring : Société Autre",
    "Débiteur : Société Autre",
    "N° TVA intracommunautaire : FR00987654322",
  ])("rejects previously unconsumed middle scope: %s", (value) => {
    const invoice = fixture();
    invoice.sourceContext!.nativePages[0]!.text = native.replace("BL n°", `${value}\nBL n°`);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each(["BL n°", "Légume synthétique", "Autre légume", "C: colis", "Mode de règlement"])(
    "rejects unknown text at every goods boundary: %s",
    (boundary) => {
      const invoice = fixture();
      invoice.sourceContext!.nativePages[0]!.text = native.replace(
        boundary,
        `Information non classée\n${boundary}`,
      );
      expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    },
  );
  it.each([
    "description",
    "quantity",
    "unit",
    "rate",
    "net",
    "missing row",
    "repeated row",
    "missing observation",
    "extra observation",
    "BL suffix",
    "BL date",
    "transport",
    "certification",
    "legend",
    "cell count",
    "party row",
  ])("binds complete own goods remainder: %s", (mode) => {
    const invoice = fixture();
    let text = native;
    const first = "Légume synthétique FRANCE . x1 KG | 1 | 1,00 | 1 | K | 3,250 2 | 3,25";
    if (mode === "description") text = text.replace("Légume synthétique", "Légume corrigé");
    if (mode === "quantity") invoice.lines[0]!.quantity = printed("2");
    if (mode === "unit") invoice.lines[0]!.quantityUnit = printed("piece");
    if (mode === "rate") invoice.lines[0]!.unitPrice = printed("4");
    if (mode === "net") invoice.lines[0]!.netAmount = printed("4");
    if (mode === "missing row") text = text.replace(first + "\n", "");
    if (mode === "repeated row") text = text.replace(first, first + "\n" + first);
    if (mode === "missing observation") invoice.lines.pop();
    if (mode === "extra observation") invoice.lines.push({ ...invoice.lines[0]!, id: "extra" });
    if (mode === "BL suffix")
      text = text.replace(
        "Transporteur Non renseigné Départ",
        "Transporteur Non renseigné Départ Bénéficiaire Autre",
      );
    if (mode === "BL date") text = text.replace("Exp. le 01/09/2026", "Exp. le 99/99/2026");
    if (mode === "transport")
      text = text.replace("Transporteur Non renseigné", "Transporteur Autre bénéficiaire");
    if (mode === "certification") text = text.replace("HVE niveau 3", "HVE niveau 3 Client Autre");
    if (mode === "legend") text = text.replace("K: kilo", "K: colis");
    if (mode === "cell count") text = text.replace(first, first + " | Autre");
    if (mode === "party row") {
      text = text.replace("Légume synthétique FRANCE . x1 KG", "Bénéficiaire : Société Autre");
      invoice.lines[0]!.description = printed("Bénéficiaire : Société Autre");
    }
    invoice.sourceContext!.nativePages[0]!.text = text;
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
  });
  it("preserves blank ancillary count cells without inventing quantities", () => {
    const invoice = fixture();
    invoice.sourceContext!.nativePages[0]!.text = native.replace(
      "| 1 | 1,00 | 1 | K |",
      "|  | 1,00 |  | K |",
    );
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });

  it("retains explicitly blank billed cells without turning them into zero", () => {
    const invoice = fixture();
    invoice.sourceContext!.nativePages[0]!.text = native.replace(
      "| 1 | 1,00 | 1 | K | 3,250 2 | 3,25",
      "| 1 |  | 1 | K |  | ",
    );
    invoice.lines[0]!.quantity = null;
    invoice.lines[0]!.unitPrice = null;
    invoice.lines[0]!.netAmount = null;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it("matches repeated descriptions by complete own rows without deduplicating", () => {
    const invoice = fixture();
    const first = invoice.lines[0]!.description.value;
    invoice.sourceContext!.nativePages[0]!.text = native.replace(
      invoice.lines[1]!.description.value,
      first,
    );
    invoice.lines[1]!.description = printed(first);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(true);
  });
  it("never fills an absent observed billing unit from the native K cell", () => {
    const invoice = fixture();
    invoice.lines[0]!.quantityUnit = null;
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
  it.each([
    "N° TVA intracommunautaire : FR00987654322",
    "TVA : FR00987654322",
    "N° Siret : 98765432100001",
    "RCS : 987654321 RCS VILLE AUTRE",
    "N° TVA intracommunautaire : FR00987654321",
    "TVA : FR00123456789",
    "N° Siret : 12345678900001",
    "Siren : 123456789",
    "VAT : FOREIGN",
    "RCS : Société Autre",
    "APE : INCONNU",
    "UTI : INCONNU",
    "N° champ inconnu : Société Autre",
    "N°TVA???",
    "No Siret : INCOMPLET",
    "N.Siret : INCOMPLET",
    "Siret???",
    "Légume synthétique ; N° TVA intracommunautaire : FR00987654322",
    "Légume synthétique TVA : FR00123456789",
    "Légume synthétique (RCS : Société Autre)",
    "Légume synthétique ; N° champ inconnu",
  ])("never turns a whole legal-labelled designation into goods: %s", (description) => {
    const invoice = fixture();
    invoice.sourceContext!.nativePages[0]!.text = native.replace(
      invoice.lines[0]!.description.value,
      description,
    );
    invoice.lines[0]!.description = printed(description);
    const before = JSON.stringify(invoice);
    expect(visualBillingCorroboration(invoice, identity).supported).toBe(false);
    expect(JSON.stringify(invoice)).toBe(before);
  });
});
