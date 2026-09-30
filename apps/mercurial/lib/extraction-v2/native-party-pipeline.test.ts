import { createHash } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { AssessmentIdentity, NativePartyCatalog, NativePartyObservation, NativePartySelection, PdfSource } from "../contracts";
import { printed, syntheticInvoice } from "../test-fixtures/v2";
import { syntheticPdf } from "../testing/synthetic-pdf";
import { assessInvoice } from "../pricing-v2/assessment";
import { buildNativePartyCatalog } from "./native-party-catalog";
import { canInspectNativePartyCatalog } from "./native-party-billing";
import { readPdf, type PdfPage } from "./pdf";
import { extractInvoices } from "./index";

const fixtureLines = [
  "Fournisseur synthetique", "8 avenue des Nuages", "69001 Ville Fictive", "TVA FR00000000000",
  "", "", "Facture SYN-2026-001", "Date facture : 01/09/2026",
  "", "", "Restaurant synthetique", "A l'attention de Camille Exemple",
  "12 rue des Tests", "75001 Ville Exemple", "France",
  "", "", "Designation Quantite PU HT Montant HT", "Cafe synthetique 8 kg 30.52 195.36",
  "", "", "Total HT : 195.36",
];
const bytes = syntheticPdf(fixtureLines);
const digest = (value: Uint8Array) => createHash("sha256").update(value).digest("hex");
const source: PdfSource = { id: "document-synthetic", hash: digest(bytes), origin: { kind: "upload", externalId: null, connectionId: null }, readBytes: async () => bytes };
const identity: AssessmentIdentity = { buyerNames: ["Restaurant synthetique"], buyerTaxIds: [], buyerPostalIdentities: [{
  version: "synthetic-v1", sourceUrl: "https://example.invalid/registry", buyerNames: ["Restaurant synthetique"],
  addressLines: ["12 rue des Tests", "75001 Ville Exemple"], countryNames: ["France"],
}] };
const image = `data:image/png;base64,${Buffer.from("synthetic image").toString("base64")}`;
function positionedPdf(lines: Array<[number, number, string]> = [
    [40, 760, "Fournisseur synthetique"], [40, 744, "8 avenue des Nuages"], [40, 728, "69001 Ville Fictive"], [40, 712, "TVA FR00000000000"],
    [40, 650, "Facture SYN-2026-001"], [40, 634, "Date facture : 01/09/2026"],
    [330, 760, "Restaurant synthetique"], [330, 744, "A l'attention de Camille Exemple"],
    [330, 728, "12 rue des Tests"], [330, 712, "75001 Ville Exemple"], [330, 696, "France"],
    [40, 500, "Designation Quantite PU HT Montant HT"], [40, 484, "Cafe synthetique 8 kg 30.52 195.36"],
    [40, 400, "Total HT : 195.36"],
    [40, 270, "IBAN :"], [330, 270, "FR7630006000011234567890189"],
    [40, 200, "E-mail :"], [330, 200, "factures@example.fr"],
  ], extraStream = ""): Buffer {
  const stream = [...lines.map(([x, y, text]) => `BT /F1 11 Tf ${x} ${y} Td (${text}) Tj ET`), extraStream].join("\n");
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) { offsets.push(Buffer.byteLength(pdf)); pdf += `${index + 1} 0 obj\n${object}\nendobj\n`; }
  const startxref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${startxref}\n%%EOF`;
  return Buffer.from(pdf);
}
const financial = () => syntheticInvoice({
  seller: { name: printed("Fournisseur synthetique"), taxId: printed("FR00000000000"), address: printed("8 avenue des Nuages, 69001 Ville Fictive, France") },
  buyer: { name: printed("Restaurant synthetique"), taxId: null, address: null },
});
const selection = (catalog: NativePartyCatalog): NativePartySelection => {
  const find = (part: string) => catalog.regions.find(region => region.rows.some(row => row.text.includes(part)))!.id;
  const billingRegionId = find("Restaurant synthetique");
  const legal = find("Fournisseur synthetique");
  const anchor = find("Facture ");
  return { assignments: catalog.regions.map(region => ({ regionId: region.id, role: region.id === billingRegionId ? "billing"
    : region.id === legal ? "legal_issuer" : region.id === anchor ? "invoice_metadata"
      : region.rows.some(row => /Designation|Cafe/.test(row.text)) ? "merchandise" : "totals" })),
    billingRegionId, issuerLegalRegionIds: [legal], invoiceAnchorRegionIds: [anchor],
    judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
    imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
};

async function runFixture(lines: string[], change?: (choice: NativePartySelection, catalog: NativePartyCatalog) => void,
  changeFinancial?: (value: ReturnType<typeof financial>) => void,
  changeObservation?: (value: NativePartyObservation) => void) {
  const input = syntheticPdf(lines);
  const document: PdfSource = { ...source, hash: digest(input), readBytes: async () => input };
  const original = financial();
  changeFinancial?.(original);
  let nativeCalls = 0;
  const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
    infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
    inferPartyPanels: async () => { throw new Error("Visual party request must be replaced"); },
    inferNativeParties: async (_page, catalog) => {
      nativeCalls++;
      const choice = selection(catalog);
      change?.(choice, catalog);
      const observation = { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
        imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
        model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
        invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      changeObservation?.(observation);
      return observation;
    },
  });
  return { invoice: result.invoices[0]!, original, nativeCalls };
}

describe("native party extraction and price admission", () => {
  it.each(["billing", "legal_issuer"] as const)("rejects an unselected separate person assigned %s", async role => {
    const lines = [...fixtureLines, "", "", "Mme Durand"];
    const { invoice, nativeCalls } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Mme Durand"))!;
      expect(extra.id).not.toBe(choice.billingRegionId);
      expect(choice.issuerLegalRegionIds).not.toContain(extra.id);
      choice.assignments.find(item => item.regionId === extra.id)!.role = role;
    });
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each([
    ["legal ID after issuer name", "Fournisseur synthetique", "Fournisseur synthetique TVA FR00123456789"],
    ["foreign VAT after issuer name", "Fournisseur synthetique", "Fournisseur synthetique TVA DE123456789"],
    ["malformed SIREN after issuer name", "Fournisseur synthetique", "Fournisseur synthetique SIREN 1234"],
    ["RCS registration number after issuer name", "Fournisseur synthetique", "Fournisseur synthetique RCS de Ville Fictive 123456789"],
    ["person after issuer street", "8 avenue des Nuages", "8 avenue des Nuages Mme Durand"],
  ] as const)("rejects %s in a complete issuer row", async (_case, oldLine, replacement) => {
    const lines = [...fixtureLines];
    lines[lines.indexOf(oldLine)] = replacement;
    const { invoice, nativeCalls } = await runFixture(lines);
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("collects a legal ID printed after the full issuer name", async () => {
    const lines = [...fixtureLines];
    lines[lines.indexOf("Fournisseur synthetique")] = "Fournisseur synthetique TVA FR00000000000";
    lines.splice(lines.indexOf("TVA FR00000000000"), 1);
    const { invoice } = await runFixture(lines);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("preserves a complete neutral company clause without a registration number", async () => {
    const lines = [...fixtureLines];
    lines[lines.indexOf("Fournisseur synthetique")] =
      "Fournisseur synthetique, SAS au capital de 1000 EUR enregistre au RCS de Ville Fictive";
    const { invoice } = await runFixture(lines);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("rejects an administrative contact containing a legal ID", async () => {
    const lines = [...fixtureLines, "", "", "Contact : SIREN 123456789"];
    const { invoice, nativeCalls } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Contact : SIREN 123456789"))!;
      choice.assignments.find(item => item.regionId === extra.id)!.role = "administrative";
    });
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("rejects an organisation acronym presented as an administrative contact", async () => {
    const lines = [...fixtureLines, "", "", "Contact : CFB"];
    const { invoice, nativeCalls } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Contact : CFB"))!;
      choice.assignments.find(item => item.regionId === extra.id)!.role = "administrative";
    });
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("retains a complete explicitly labelled personal administrative contact", async () => {
    const lines = [...fixtureLines, "", "", "Contact : Camille Exemple"];
    const { invoice } = await runFixture(lines, (choice, catalog) => {
      const extra = catalog.regions.find(region => region.rows.some(row => row.text === "Contact : Camille Exemple"))!;
      choice.assignments.find(item => item.regionId === extra.id)!.role = "administrative";
    });
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("rejects a legal ID hidden in a shared-baseline administrative contact value", async () => {
    const input = positionedPdf(undefined, "BT /F1 11 Tf 40 120 Td (Contact :) Tj ET\nBT /F1 11 Tf 330 120 Td (SIREN 123456789) Tj ET");
    const document = { ...source, hash: digest(input), readBytes: async () => input };
    const original = financial();
    const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => { throw new Error("Unexpected visual request"); },
      inferNativeParties: async (_page, catalog) => {
        const choice = selection(catalog);
        for (const item of choice.assignments) {
          const text = catalog.regions.find(region => region.id === item.regionId)!.rows.map(row => row.text).join(" ");
          if (/IBAN|FR763/.test(text)) item.role = "payment";
          if (/E-mail|factures@example/.test(text)) item.role = "contact";
          if (/Contact :|SIREN 123456789/.test(text)) item.role = "administrative";
        }
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      },
    });
    const invoice = result.invoices[0]!;
    expect(invoice.nativePartySource!.baselineRows.some(row => row.fragments.some(fragment => fragment.text === "Contact :")
      && row.fragments.some(fragment => fragment.text === "SIREN 123456789"))).toBe(true);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("supports the complete Total a regler field", async () => {
    const lines = [...fixtureLines];
    lines[lines.indexOf("Total HT : 195.36")] = "Total a regler : 195.36";
    const { invoice, nativeCalls } = await runFixture(lines);
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });
  it("admits the unchanged financial price through one native selector using the real PDF reader", async () => {
    const original = financial();
    let financialCalls = 0; let nativeCalls = 0; let visualCalls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity,
      renderPage: async () => image,
      infer: async () => { financialCalls++; return { complete: true, processedPages: [1], invoices: [original] }; },
      inferPartyPanels: async () => { visualCalls++; return []; },
      inferNativeParties: async (page: PdfPage, catalog: NativePartyCatalog) => {
        nativeCalls++;
        expect(page.nativeLayout).toBeDefined();
        expect(catalog).toEqual(buildNativePartyCatalog(page, source.hash));
        const choice = selection(catalog);
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: source.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: source.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } as NativePartyObservation;
      },
    });
    const invoice = result.invoices[0]!;
    const assessed = assessInvoice(invoice, identity);
    expect([financialCalls, nativeCalls, visualCalls]).toEqual([1, 1, 0]);
    expect(invoice.seller).toEqual(original.seller);
    expect(invoice.lines).toEqual(original.lines);
    expect(assessed.status).toBe("accepted");
    expect(assessed.lines[0]!.unitPrice).toBe("24.42000000");
    expect(assessInvoice(JSON.parse(JSON.stringify(invoice)), identity).status).toBe("accepted");
  });

  it("uses the production native adapter as the second request after the financial observation", async () => {
    const sourcePage = (await readPdf(bytes))[0]!;
    const catalog = buildNativePartyCatalog(sourcePage, source.hash)!;
    let calls = 0;
    vi.stubEnv("OPENCODE_GO_API_KEY", "synthetic-test-key");
    vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls++;
      const body = JSON.parse(String(init?.body));
      expect(body.model).toBe("deepseek-v4.1-flash");
      return new Response(JSON.stringify({ model: "deepseek-v4.1-flash", choices: [{ finish_reason: "stop",
        message: { content: JSON.stringify({ complete: true, selection: selection(catalog) }) } }] }));
    });
    try {
      const result = await extractInvoices(source, { trustedIdentity: identity, renderPage: async () => image,
        infer: async () => ({ complete: true, processedPages: [1], invoices: [financial()] }),
        inferPartyPanels: async () => { throw new Error("Visual party request must not run"); },
      });
      expect(calls).toBe(1);
      expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBe("24.42000000");
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });

  it("ignores absent and separately formatted financial seller addresses when native legal text is complete", async () => {
    for (const address of [null, printed("8 avenue des Nuages\n69001 Ville Fictive")]) {
      const { invoice, original, nativeCalls } = await runFixture(fixtureLines, undefined, value => { value.seller.address = address; });
      expect(nativeCalls).toBe(1);
      expect(invoice.seller.address).toEqual(original.seller.address);
      expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
    }
  });

  it("consumes separate payment and contact label/value regions through complete shared baselines", async () => {
    const input = positionedPdf();
    const document = { ...source, hash: digest(input), readBytes: async () => input };
    const original = financial();
    const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => { throw new Error("Unexpected visual request"); },
      inferNativeParties: async (_page, catalog) => {
        const choice = selection(catalog);
        for (const item of choice.assignments) {
          const lines = catalog.regions.find(region => region.id === item.regionId)!.rows.map(row => row.text).join(" ");
          if (/IBAN|FR763/.test(lines)) item.role = "payment";
          if (/E-mail|factures@example/.test(lines)) item.role = "contact";
        }
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      },
    });
    const invoice = result.invoices[0]!;
    expect(invoice.nativePartySource!.baselineRows.some(row => row.fragments.length > 1
      && row.fragments.some(fragment => fragment.text === "IBAN :")
      && row.fragments.some(fragment => fragment.text === "FR7630006000011234567890189"))).toBe(true);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("admits columnar merchandise, split totals, mixed administration and a complete inline legal footer", async () => {
    const layout: Array<[number, number, string]> = [
      [40, 760, "8 avenue des Nuages"], [40, 744, "69001 Ville Fictive"], [40, 728, "France"],
      [40, 712, "Tel : 06 47 79 52 56"], [40, 696, "Email : contact@example.fr"],
      [330, 760, "Restaurant synthetique"], [330, 744, "A l'attention de Camille Exemple"],
      [330, 728, "12 rue des Tests"], [330, 712, "75001 Ville Exemple"], [330, 696, "France"],
      [40, 650, "Facture SYN-2026-001"], [40, 634, "Date facture : 01/09/2026"],
      [40, 500, "Nom / Code"], [115, 500, "Description"], [300, 500, "Qte"], [365, 500, "PU HT"], [445, 500, "TVA"], [510, 500, "Total HT"],
      [40, 484, "113"], [115, 484, "Cafe synthetique"], [300, 484, "8"], [365, 484, "30.52"], [445, 484, "20 %"], [510, 484, "195.36"],
      [115, 468, "LOT TEST-001"],
      [380, 400, "Total net HT"], [510, 400, "195.36"], [380, 384, "TVA 20%"], [510, 384, "39.07"],
      [40, 310, "Moyen de reglement :"], [220, 310, "virement bancaire"],
      [40, 294, "Delai de reglement :"], [220, 294, "a 30 jours"],
      [40, 278, "Date limite de reglement :"], [220, 278, "09/11/2026"],
      [40, 262, "Banque :"], [220, 262, "Caisse d'Epargne Professionnels - COMPTE COURANT"],
      [220, 246, "BIC : CEPAFRPP450"], [220, 230, "IBAN : FR7614505000010800460146245"],
      [40, 214, "Numero de suivi :"], [220, 214, "123456789"],
      [40, 198, "Url de suivi :"], [220, 198, "https://example.invalid/tracking/123"],
      [40, 182, "Tel. fixe :"], [220, 182, "06 47 79 52 56"],
      [40, 166, "Tel. mobile :"], [220, 166, "06 47 79 52 56"],
      [40, 80, "Fournisseur synthetique, SAS au capital de 1000 EUR enregistre au RCS de Ville Fictive"],
      [40, 64, "8 avenue des Nuages, 69001 Ville Fictive / SIREN : 000000000 / TVA Intracom : FR00000000000"],
      [40, 48, "SAV : contact@example.fr"],
    ];
    const extract = async (lines: Array<[number, number, string]>) => {
      const input = positionedPdf(lines);
      const document = { ...source, hash: digest(input), readBytes: async () => input };
      const original = financial();
      const result = await extractInvoices(document, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferPartyPanels: async () => { throw new Error("Unexpected visual request"); },
      inferNativeParties: async (_page, catalog) => {
        const role = (region: NativePartyCatalog["regions"][number]): NativePartySelection["assignments"][number]["role"] => {
          const y = region.bounds.y0;
          if (y > 700) return "legal_issuer";
          if (y > 470) return "administrative";
          if (y > 385) return "totals";
          if (y > 280) return "merchandise";
          if (y > 140) return "invoice_metadata";
          return region.bounds.x0 > 250 ? "billing" : "issuer_header";
        };
        const assignments = catalog.regions.map(region => ({ regionId: region.id, role: role(region) }));
        const choice: NativePartySelection = { assignments,
          billingRegionId: assignments.find(item => item.role === "billing")!.regionId,
          issuerLegalRegionIds: assignments.filter(item => item.role === "legal_issuer").map(item => item.regionId),
          invoiceAnchorRegionIds: assignments.filter(item => item.role === "invoice_metadata").map(item => item.regionId),
          judgments: { recipientRole: "billing", legalIssuerRelation: "same_issuer", nativeRemainder: "accounted",
            imageNativeAgreement: "agrees", nonNativeContent: "no_relevant_text" }, conflicts: [], issues: [] };
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: document.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: document.id,
          invoiceId: original.id, page: 1, complete: true, selection: choice } satisfies NativePartyObservation;
      },
      });
      return result.invoices[0]!;
    };
    const invoice = await extract(layout);
    expect(invoice.nativePartySource!.baselineRows.some(row => row.fragments.length >= 5)).toBe(true);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBe("24.42000000");
    const unlabelled = await extract([...layout, [40, 150, "Mme Durand"]]);
    expect(assessInvoice(unlabelled, identity).lines[0]!.unitPrice).toBeNull();
    const headerResidue = await extract(layout.map(([x, y, text]) =>
      [x, y, text === "8 avenue des Nuages" && y === 760 ? "8 avenue des Nuages Mme Durand" : text]));
    expect(assessInvoice(headerResidue, identity).lines[0]!.unitPrice).toBeNull();
    const contactEmail = await extract(layout.map(([x, y, text]) =>
      [x, y, text === "SAV : contact@example.fr" ? "SAV : service.client@example.fr" : text]));
    expect(assessInvoice(contactEmail, identity).lines[0]!.unitPrice).toBe("24.42000000");
    for (const explicitField of ["Client : Mme Durand", "SIREN 123456789"]) {
      const disguised = await extract([...layout, [115, 452, explicitField], [510, 452, "0.00"]]);
      const sourceRegion = disguised.nativePartySource!.regions.find(region =>
        region.rows.some(row => row.text.includes(explicitField)))!;
      expect(disguised.nativePartyObservation!.selection.assignments.find(assignment =>
        assignment.regionId === sourceRegion.id)?.role).toBe("merchandise");
      expect(assessInvoice(disguised, identity).lines[0]!.unitPrice).toBeNull();
    }
  });

  it("selects the native test dependency without requiring a visual party dependency", async () => {
    const original = financial();
    let calls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [original] }),
      inferNativeParties: async (_page, catalog) => {
        calls++;
        return { version: 1, provenance: "native-anchored-model-role", sourceHash: source.hash, catalogHash: catalog.catalogHash,
          imageHash: digest(Buffer.from(image.split(",")[1]!, "base64")), requestHash: "b".repeat(64), responseHash: "c".repeat(64),
          model: "deepseek-v4.1-flash", observedAt: "2026-09-30T00:00:00.000Z", documentId: source.id,
          invoiceId: original.id, page: 1, complete: true, selection: selection(catalog) } satisfies NativePartyObservation;
      },
    });
    expect(calls).toBe(1);
    expect(assessInvoice(result.invoices[0]!, identity).lines[0]!.unitPrice).toBe("24.42000000");
  });

  it("permits only a coherent complete two-item residual page counter", async () => {
    const base = [
      [40, 760, "Fournisseur synthetique"], [40, 744, "8 avenue des Nuages"], [40, 728, "69001 Ville Fictive"],
      [40, 712, "TVA FR00000000000"], [40, 650, "Facture SYN-2026-001"],
      [330, 760, "Restaurant synthetique"], [330, 744, "12 rue des Tests"], [330, 728, "75001 Ville Exemple"],
      [40, 500, "Designation Quantite PU HT Montant HT"], [40, 484, "Cafe synthetique 8 kg 30.52 195.36"],
      [40, 400, "Total HT : 195.36"],
    ] satisfies Array<[number, number, string]>;
    const catalogFor = async (secondX: number) => {
      const input = positionedPdf(base,
        `BT /F1 11 Tf 1 0 0.25 1 40 30 Tm (Page) Tj ET\nBT /F1 11 Tf 1 0 0.25 1 ${secondX} 30 Tm (1/1) Tj ET`);
      return buildNativePartyCatalog((await readPdf(input))[0]!, digest(input))!;
    };
    const coherent = await catalogFor(75);
    expect(coherent.residualItemIds.filter(id => coherent.nativeLayout.items.find(item => item.id === id)?.str.trim())).toHaveLength(2);
    expect(canInspectNativePartyCatalog(coherent)).toBe(true);
    expect(canInspectNativePartyCatalog(await catalogFor(450))).toBe(false);
  });

  it("falls back before native dispatch when source geometry is unsupported", async () => {
    let nativeCalls = 0, visualCalls = 0;
    const result = await extractInvoices(source, { trustedIdentity: identity,
      readPdf: async input => {
        const page = (await readPdf(input))[0]!;
        page.nativeLayout!.fonts[0]!.vertical = true;
        return [page];
      }, renderPage: async () => image,
      infer: async () => ({ complete: true, processedPages: [1], invoices: [financial()] }),
      inferNativeParties: async () => { nativeCalls++; return null; },
      inferPartyPanels: async () => { visualCalls++; return []; },
    });
    expect([nativeCalls, visualCalls]).toEqual([0, 1]);
    expect(result.invoices[0]!.nativePartyReviewRequested).toBeUndefined();
    expect(result.invoices[0]!.visualPartyReviewRequested).toBe(true);
  });

  it.each([
    ["unmarked personal coaddressee", (lines: string[]) => lines.splice(lines.indexOf("Restaurant synthetique") + 1, 0, "Mme Durand")],
    ["inline composite recipient", (lines: string[]) => { lines[lines.indexOf("Restaurant synthetique")] = "Restaurant synthetique et Mme Durand"; }],
    ["CFB buyer", (lines: string[]) => lines.splice(lines.indexOf("Restaurant synthetique") + 1, 0, "CFB")],
    ["missing issuer legal ID", (lines: string[]) => lines.splice(lines.indexOf("TVA FR00000000000"), 1)],
    ["foreign issuer legal ID", (lines: string[]) => { lines[lines.indexOf("TVA FR00000000000")] = "TVA DE00000000000"; }],
    ["contradictory issuer legal IDs", (lines: string[]) => lines.splice(lines.indexOf("TVA FR00000000000") + 1, 0, "SIREN 123456789")],
    ["payment beneficiary inside issuer record", (lines: string[]) => lines.splice(lines.indexOf("TVA FR00000000000") + 1, 0, "Beneficiaire : Fournisseur synthetique")],
    ["wrong invoice reference", (lines: string[]) => { lines[lines.indexOf("Facture SYN-2026-001")] = "Facture OTHER-2026-001"; }],
    ["wrong invoice date", (lines: string[]) => { lines[lines.indexOf("Date facture : 01/09/2026")] = "Date facture : 02/09/2026"; }],
    ["unrelated person hidden in merchandise", (lines: string[]) => lines.splice(lines.indexOf("Cafe synthetique 8 kg 30.52 195.36") + 1, 0, "Mme Durand")],
    ["explicit competing client disguised as merchandise", (lines: string[]) => lines.splice(lines.indexOf("Cafe synthetique 8 kg 30.52 195.36") + 1, 0, "Client : Mme Durand 0.00")],
    ["explicit legal ID disguised as merchandise", (lines: string[]) => lines.splice(lines.indexOf("Cafe synthetique 8 kg 30.52 195.36") + 1, 0, "SIREN 123456789 0.00")],
    ["unrelated person hidden in totals", (lines: string[]) => { lines[lines.indexOf("Total HT : 195.36")] = "Total HT : 195.36 Mme Durand"; }],
    ["adjacent competing recipient", (lines: string[]) => lines.splice(lines.indexOf("France") + 1, 0, "Autre Restaurant")],
    ["table-shaped header outside merchandise scope", (lines: string[]) => lines.unshift("Designation Quantite PU HT Montant HT", "Faux article 1 kg 2.00", "", "")],
  ] as const)("withholds prices for %s from complete source", async (_name, edit) => {
    const lines = [...fixtureLines]; edit(lines);
    const { invoice, nativeCalls } = await runFixture(lines);
    expect(nativeCalls).toBe(1);
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each([
    ["shipping-only buyer", (choice: NativePartySelection) => { choice.judgments.recipientRole = "shipping"; }],
    ["different legal issuer", (choice: NativePartySelection) => { choice.judgments.legalIssuerRelation = "different_party"; }],
    ["unknown legal issuer", (choice: NativePartySelection) => { choice.judgments.legalIssuerRelation = "unknown"; }],
    ["conflicting legal issuer", (choice: NativePartySelection) => { choice.judgments.legalIssuerRelation = "conflicting"; }],
    ["unknown image agreement", (choice: NativePartySelection) => { choice.judgments.imageNativeAgreement = "unknown"; }],
    ["relevant non-native content", (choice: NativePartySelection) => { choice.judgments.nonNativeContent = "relevant_text"; }],
    ["unresolved content", (choice: NativePartySelection) => { choice.issues.push("Unknown source content"); }],
    ["provider issue about an allowed contact", (choice: NativePartySelection) => { choice.issues.push("Explicitly labelled attention contact present"); }],
    ["competing recipient conflict", (choice: NativePartySelection) => { choice.conflicts.push("Competing billed recipients"); }],
    ["unknown role", (choice: NativePartySelection) => { choice.assignments.find(item => item.role === "totals")!.role = "unknown"; }],
    ["payment beneficiary as legal issuer", (choice: NativePartySelection) => { choice.assignments.find(item => item.role === "legal_issuer")!.role = "payment"; }],
    ["duplicate legal selection", (choice: NativePartySelection) => { choice.issuerLegalRegionIds.push(choice.issuerLegalRegionIds[0]!); }],
  ] as const)("withholds prices for %s despite model assignment", async (_name, edit) => {
    const { invoice, nativeCalls } = await runFixture(fixtureLines, edit);
    expect(nativeCalls).toBe(1);
    const observation = structuredClone(invoice.nativePartyObservation);
    const assessed = assessInvoice(invoice, identity);
    expect(assessed.lines[0]!.unitPrice).toBeNull();
    expect(assessed.extracted.nativePartyObservation).toEqual(observation);
  });

  it("preserves the native inspection obligation after a malformed answer and serialization", async () => {
    const { invoice } = await runFixture(fixtureLines, choice => { choice.assignments.pop(); });
    expect(invoice.nativePartyReviewRequested).toBe(true);
    expect(invoice.visualPartyReviewRequested).toBeUndefined();
    expect(assessInvoice(JSON.parse(JSON.stringify(invoice)), identity).lines[0]!.unitPrice).toBeNull();
    const altered = structuredClone(invoice);
    altered.nativePartyReviewRequested = undefined;
    altered.nativePartyObservation = undefined;
    expect(assessInvoice(altered, identity).lines[0]!.unitPrice).toBeNull();
  });

  it.each([
    ["stale source", (item: NativePartyObservation) => { item.sourceHash = "d".repeat(64); }],
    ["stale catalog", (item: NativePartyObservation) => { item.catalogHash = "d".repeat(64); }],
    ["stale image", (item: NativePartyObservation) => { item.imageHash = "d".repeat(64); }],
    ["foreign page", (item: NativePartyObservation) => { item.page = 2; }],
    ["foreign invoice", (item: NativePartyObservation) => { item.invoiceId = "another-invoice"; }],
  ] as const)("keeps the native obligation when attachment reports %s", async (_name, edit) => {
    const { invoice } = await runFixture(fixtureLines, undefined, undefined, edit);
    expect(invoice.nativePartyReviewRequested).toBe(true);
    expect(invoice.nativePartyObservation).toBeUndefined();
    expect(assessInvoice(invoice, identity).lines[0]!.unitPrice).toBeNull();
  });

  it("recomputes source membership and ignores stored review findings", async () => {
    const { invoice } = await runFixture(fixtureLines);
    const benign = { ...invoice, reviewFindings: [] };
    expect(assessInvoice(benign, identity).status).toBe("accepted");
    const altered = structuredClone(benign);
    altered.nativePartySource!.regions[0]!.rows[0]!.text = "Different issuer";
    expect(assessInvoice(altered, identity).lines[0]!.unitPrice).toBeNull();
    const financialIssue = { ...benign, issues: ["Unresolved printed amount"] };
    expect(assessInvoice(financialIssue, identity).lines[0]!.unitPrice).toBeNull();
  });
});
