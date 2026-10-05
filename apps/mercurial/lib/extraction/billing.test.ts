import { describe, expect, it } from "vitest";
import type { ExtractedInvoice, PdfSource } from "../contracts";
import { assessInvoice } from "../pricing/assessment";
import { printed, syntheticInvoice } from "../test-fixtures/mercurial";
import { extractInvoices } from "./index";

const identity = { buyerNames: ["Restaurant témoin"], buyerTaxIds: [] };
const source: PdfSource = { id: "source", hash: "b".repeat(64),
  origin: { kind: "upload", externalId: null, connectionId: null },
  readBytes: async () => new Uint8Array([37, 80, 68, 70]) };
const address = "14 rue Fictive\n44000 Exemple";
const buyer = (quote: string) => ({ name: printed("Restaurant témoin", quote), taxId: null, address: printed(address) });
const invoice = (quote: string, changes: Partial<ExtractedInvoice> = {}) => syntheticInvoice({
  documentId: source.id, buyer: buyer(quote), ...changes,
});

describe("source-backed billing eligibility", () => {
  it.each([
    "Restaurant témoin",
    "Adresse de livraison\nRestaurant témoin\n14 rue Fictive\n44000 Exemple",
    "Facturé à : Mme Alice Exemple\nRestaurant témoin\n14 rue Fictive\n44000 Exemple",
    "Facturé à : Restaurant témoin\nMme Alice Exemple\n14 rue Fictive\n44000 Exemple",
    "Facturé à : Mme Alice Exemple\nÀ l’attention de Restaurant témoin\n14 rue Fictive\n44000 Exemple",
    "Adresse de livraison\nClient : Restaurant témoin\n14 rue Fictive",
    "LIVRAISON\nClient : Restaurant témoin\n14 rue Fictive",
    "Contact : Mme Alice Exemple\nClient : Restaurant témoin\n14 rue Fictive",
  ])("retains an unsupported buyer candidate without admitting it: %s", (quote) => {
    const input = invoice(quote);
    const result = assessInvoice(input, identity);
    expect(result.status).toBe("indeterminate");
    expect(result.reasons).toContain("buyer_billing_role_unestablished");
    expect(result.lines[0]?.unitPrice).toBeNull();
    expect(result.extracted.buyer).toEqual(input.buyer);
  });

  it.each([
    "Client : Restaurant témoin",
    "Client\nRestaurant témoin\n14 rue Fictive",
    "Facturé à : Restaurant témoin\n14 rue Fictive\n44000 Exemple",
    "Adresse de facturation\nRestaurant témoin\nÀ l’attention de Mme Alice Exemple\n14 rue Fictive\n44000 Exemple",
    "Bill to: Restaurant témoin\nContact: Alice Example\n14 rue Fictive\n44000 Exemple",
    "Facturé à : Restaurant témoin\nLIVRAISON\nDépôt fictif\n20 rue Autre",
  ])("accepts the evidenced billing identity with a distinct seller: %s", (quote) => {
    expect(assessInvoice(invoice(quote), identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it.each([
    "FACTURATION\nRestaurant témoin\n14 rue Fictive\n44000 Exemple",
    "Facturation : Restaurant témoin\n14 rue Fictive\n44000 Exemple",
    "Adresse de facturation\nN° compte client : 12345\nRestaurant témoin\n14 rue Fictive",
    "Adresse de facturation\nCode client : 12345\nRestaurant témoin\n14 rue Fictive",
  ])("recognizes an explicit billing recipient around a heading or account metadata: %s", (quote) => {
    const input = invoice(quote);
    expect(assessInvoice(input, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
    expect(input.buyer.name?.evidence).toEqual([{ page: 1, text: quote }]);
  });

  it.each([
    "Facturation applicable au Restaurant témoin",
    "FACTURATION\nN° compte client : 12345 Mme Alice Exemple\nRestaurant témoin\n14 rue Fictive",
    "Facturé à : Restaurant témoin\nCode client : 12345 Mme Alice Exemple\n14 rue Fictive",
    "Facturé à Restaurant témoin Mme Alice Exemple 14 rue Fictive 44000 Exemple",
    "Facturé à Mme Alice Exemple Restaurant témoin 14 rue Fictive 44000 Exemple",
    "FACTURATION\nRestaurant témoin | Mme Alice Exemple\n14 rue Fictive | 20 rue Autre",
  ])("does not turn prose, account annotations or another addressee into billing support: %s", (quote) => {
    expect(assessInvoice(invoice(quote), identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it.each([
    "14 rue Fictive Mme Alice Exemple",
    "14 rue Fictive Autre SARL",
    "14 rue Fictive 44000 Exemple Mme Alice Exemple",
    "14 rue Fictive 44000 Exemple Atelier Exemple",
  ])("does not swallow a trailing recipient as part of an inline address: %s", (suffix) => {
    const input = invoice(`Facturé à Restaurant témoin ${suffix}`);
    expect(assessInvoice(input, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it.each([null, printed(address), printed("14 rue Fictive 44000 Exemple", "Facturé à Restaurant témoin 14 rue Fictive 44000 Exemple")])(
    "keeps an inline recipient/address span ambiguous even with a matching separate address quote", (observedAddress) => {
      const input = invoice("Facturé à Restaurant témoin 14 rue Fictive 44000 Exemple");
      input.buyer.address = observedAddress;
      expect(assessInvoice(input, identity).status).toBe("indeterminate");
    });

  it.each([
    { quote: "Facturé à Restaurant témoin 14 rue Fictive 44000 Exemple Mme Alice Exemple",
      address: "14 rue Fictive\n44000 Exemple Mme Alice Exemple" },
    { quote: "Facturé à Restaurant témoin 14 rue Fictive Mme Alice Exemple 44000 Exemple",
      address: "14 rue Fictive Mme Alice Exemple\n44000 Exemple" },
  ])("retains a personal tail even when the model repeats it in its address observation: $address", ({ quote, address }) => {
    const input = invoice(quote);
    input.buyer.address = printed(address);
    const actual = assessInvoice(input, identity);
    expect(actual).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
    expect(actual.extracted.buyer).toEqual(input.buyer);
  });

  it("lets a complete billing block defeat an isolated approved-name snippet", () => {
    const input = invoice("Restaurant témoin", { evidence: [{ page: 1,
      text: "Adresse de facturation\nMme Alice Exemple\nRestaurant témoin\n14 rue Fictive\n44000 Exemple" }] });
    expect(assessInvoice(input, identity).status).toBe("indeterminate");
  });

  it.each([
    { complete: "FACTURATION\nRestaurant témoin\n14 rue Fictive", fragment: "FACTURATION" },
    { complete: "Facturé à : Restaurant témoin\n14 rue Fictive\n44000 Exemple",
      fragment: "Facturé à | Livré à\n14 rue Fictive | 20 rue Autre" },
  ])("uses a complete same-page billing observation alongside an agreeing identity-free fragment: $fragment", ({ complete, fragment }) => {
    const input = invoice(complete, { evidence: [{ page: 1, text: fragment }] });
    expect(assessInvoice(input, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
    expect(input.evidence).toEqual([{ page: 1, text: fragment }]);
  });

  it.each([
    "Facturé à | Livré à | FACTURE\n14 rue Fictive | 20 rue Autre",
    "Facturé à | Livré à | FACTURE\n14 rue Fictive | Mme Alice Exemple",
    "Facturé à | Livré à | FACTURE\n14 rue Fictive",
    "Facturé à | Livré à | FACTURE\n14 rue Fictive | 20 rue Autre | Mme Alice Exemple",
    "Facturé à | Livré à\n14 rue Fictive | Mme Alice Exemple",
    "Facturé à | Livré à | FACTURE\n20 rue Autre | 14 rue Fictive",
    "Facturé à | Livré à | FACTURE\nMme Alice Exemple | 20 rue Autre",
    "Facturé à | Mme Alice Exemple\n14 rue Fictive | 20 rue Autre",
    "Facturé à\n14 rue Fictive | Mme Alice Exemple",
  ])("keeps a conflicting or unlabelled fragment as a veto: %s", (fragment) => {
    const input = invoice("Facturé à : Restaurant témoin\n14 rue Fictive\n44000 Exemple", { evidence: [{ page: 1, text: fragment }] });
    expect(assessInvoice(input, identity).status).toBe("indeterminate");
  });

  it("does not borrow a complete block from another page to resolve an empty heading", () => {
    const input = invoice("FACTURATION\nRestaurant témoin\n14 rue Fictive", {
      pages: [1, 2], evidence: [{ page: 2, text: "FACTURATION" }],
    });
    expect(assessInvoice(input, identity).status).toBe("indeterminate");
  });

  it("does not establish a buyer from an address-only billing fragment", () => {
    const input = invoice("Restaurant témoin", { evidence: [{ page: 1, text: "Facturé à | Livré à | FACTURE\n14 rue Fictive | 20 rue Autre" }] });
    expect(assessInvoice(input, identity).status).toBe("indeterminate");
  });

  it("does not use a billing label from a different invoice page", () => {
    const input = invoice("Restaurant témoin", { evidence: [{ page: 2, text: "Client : Restaurant témoin" }] });
    expect(assessInvoice(input, identity).status).toBe("indeterminate");
  });

  it("does not let a trusted tax identifier bypass an unsupported billing role", () => {
    const input = invoice("Adresse de livraison\nRestaurant témoin", {
      buyer: { ...buyer("Restaurant témoin"), taxId: printed("FR12345") },
    });
    expect(assessInvoice(input, { buyerNames: [], buyerTaxIds: ["FR12345"] }).status).toBe("indeterminate");
  });

  it("does not remove a footer code using an account row without invoice ownership", () => {
    const input = invoice("Adresse de facturation\nN° compte client : 12345\nRestaurant témoin\n14 rue Fictive", {
      evidence: [{ page: 1, text: "Client : 12345 Restaurant témoin\nNet à payer : 234.43" }],
    });
    expect(assessInvoice(input, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it.each([
    "Facture AUTRE\nN° compte client : 12345",
    "N° compte client : 12345",
    "FACTURE | DATE | CLIENT\nSYN-2026-001 | 01/09/2026 | 12345 | Mme Alice Exemple",
    "FACTURE | DATE | CLIENT | AUTRE\nSYN-2026-001 | 01/09/2026 | 12345 | Mme Alice Exemple",
  ])("does not hide an extra party or borrow an unbound customer code: %s", (quote) => {
    const input = invoice("Client : 12345 Restaurant témoin", { evidence: [{ page: 1, text: quote }] });
    expect(assessInvoice(input, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it.each([
    "Client : 99999 Restaurant témoin",
    "Client : 12345 Mme Alice Exemple",
    "Client : 12345 Restaurant témoin Mme Alice Exemple",
  ])("does not strip an unknown code or a competing recipient from a customer reference: %s", (footer) => {
    const input = invoice("Adresse de facturation\nN° compte client : 12345\nRestaurant témoin\n14 rue Fictive", {
      evidence: [{ page: 1, text: footer }],
    });
    expect(assessInvoice(input, identity).status).toBe("indeterminate");
  });
});

describe("billing source recovery", () => {
  async function extract(text: string, quote: string, revisedQuote = quote, ownPages = [1]) {
    let calls = 0;
    const result = await extractInvoices(source, {
      trustedIdentity: identity,
      readPdf: async () => [{ page: 1, text, image: null },
        ...(ownPages.length > 1 ? [{ page: 2, text: "Suite", image: null }] : [])],
      renderPage: async () => "data:image/png;base64,AA==",
      infer: async () => ({ complete: true, processedPages: ownPages,
        invoices: [invoice(++calls === 1 ? quote : revisedQuote, { pages: ownPages })] }),
    });
    return { result, calls };
  }

  it("retains an invoice metadata table as account provenance instead of another billed party", async () => {
    const block = "FACTURATION\nRestaurant témoin\n14 rue Fictive";
    const account = "FACTURE | DATE | CLIENT\nSYN-2026-001 | 01/09/2026 | 12345";
    const text = `${block}\n${account}\nClient : 12345 Restaurant témoin\nNet à\nPayer : 234.43`;
    const { result, calls } = await extract(text, block);
    const actual = result.invoices[0]!;
    expect(calls).toBe(1);
    expect(actual.buyer.name?.evidence).toContainEqual({ page: 1, text: account });
    expect(actual.buyer.name?.evidence).toContainEqual({ page: 1, text: "Client : 12345 Restaurant témoin" });
    expect(assessInvoice(actual, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it("does not borrow an account table belonging to another invoice on the same page", async () => {
    const block = "FACTURATION\nRestaurant témoin\n14 rue Fictive";
    const text = `${block}\nFACTURE | DATE | CLIENT\nSYN-OTHER | 01/09/2026 | 12345\nClient : 12345 Restaurant témoin`;
    const { result } = await extract(text, block);
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("indeterminate");
  });

  it("binds a narrowed response to the complete native billing block", async () => {
    const text = "Facture SYN\nAdresse de facturation\nMme Alice Exemple\nRestaurant témoin\n14 rue Fictive\n44000 Exemple\nDésignation | Quantité | Total HT";
    const { result, calls } = await extract(text, "Facturé à : Restaurant témoin");
    const actual = result.invoices[0]!;
    expect(calls).toBe(2);
    expect(actual.buyer.name?.value).toBe("Restaurant témoin");
    expect(actual.buyer.name?.evidence).toContainEqual({ page: 1,
      text: "Adresse de facturation\nMme Alice Exemple\nRestaurant témoin\n14 rue Fictive" });
    expect(assessInvoice(actual, identity).status).toBe("indeterminate");
  });

  it("keeps the full native rows when billing and shipping occupy separate columns", async () => {
    const block = "Adresse de livraison | Adresse de facturation\nRestaurant témoin | Mme Alice Exemple\n14 rue Fictive | Restaurant témoin\n44000 Exemple | 14 rue Fictive";
    const { result } = await extract(`Facture SYN\n${block}\n | 44000 Exemple`, "Restaurant témoin");
    const actual = result.invoices[0]!;
    expect(actual.buyer.name?.evidence).toContainEqual({ page: 1, text: block });
    expect(assessInvoice(actual, identity).status).toBe("indeterminate");
  });

  it.each([" | ", "  "])("does not discard an unlabelled competing recipient cell separated by %j", async (separator) => {
    const block = `Adresse de facturation\nRestaurant témoin${separator}Mme Alice Exemple\n14 rue Fictive${separator}20 rue Autre`;
    const { result, calls } = await extract(block, "Facturé à : Restaurant témoin");
    const actual = result.invoices[0]!;
    expect(actual.buyer.name?.evidence).toContainEqual({ page: 1, text: block });
    expect(actual.buyer.name?.value).toBe("Restaurant témoin");
    expect(calls).toBe(2);
    expect(assessInvoice(actual, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it.each([" | ", "  "])("retains an explicitly labelled billing/delivery column pair separated by %j", async (separator) => {
    const block = `Adresse de livraison${separator}Adresse de facturation\nDépôt fictif${separator}Restaurant témoin\n20 rue Autre${separator}14 rue Fictive`;
    const { result } = await extract(block, "Restaurant témoin");
    expect(assessInvoice(result.invoices[0]!, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it("recognizes standalone billing and delivery headings in separate columns", async () => {
    const block = "LIVRAISON | FACTURATION\nDépôt fictif | Restaurant témoin\n20 rue Autre | 14 rue Fictive";
    const { result } = await extract(block, "Restaurant témoin");
    expect(assessInvoice(result.invoices[0]!, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it("does not treat a delivery charge label without recipient context as a shipping address", async () => {
    const { result, calls } = await extract("Facture SYN\nDésignation | Montant\nLivraison", "Facturé à : Restaurant témoin");
    expect(calls).toBe(1);
    expect(assessInvoice(result.invoices[0]!, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it("does not infer a stable column role from a changing column count", async () => {
    const block = "Adresse de livraison | Adresse de facturation\nDépôt fictif | Restaurant témoin | Mme Alice Exemple\n20 rue Autre | 14 rue Fictive";
    const { result, calls } = await extract(block, "Facturé à : Restaurant témoin");
    expect(calls).toBe(2);
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("indeterminate");
  });

  it.each([
    "Adresse de livraison\nClient : Restaurant témoin\n14 rue Fictive",
    "Adresse de livraison\nRestaurant témoin\n14 rue Fictive",
    "Contact : Mme Alice Exemple\nClient : Restaurant témoin\n14 rue Fictive",
  ])("keeps the native enclosing non-billing role ahead of a narrowed quote: %s", async (block) => {
    const { result, calls } = await extract(block, "Facturé à : Restaurant témoin");
    const actual = result.invoices[0]!;
    expect(actual.buyer.name?.evidence).toContainEqual({ page: 1, text: block });
    expect(calls).toBe(2);
    expect(assessInvoice(actual, identity)).toMatchObject({ status: "indeterminate", lines: [{ unitPrice: null }] });
  });

  it("allows a separately labelled billing block after a delivery block", async () => {
    const shipping = "Adresse de livraison\nClient : Dépôt fictif\n20 rue Autre";
    const billing = "Adresse de facturation\nRestaurant témoin\nÀ l’attention de Mme Alice Exemple\n14 rue Fictive";
    const { result } = await extract(`${shipping}\n${billing}`, "Restaurant témoin");
    expect(assessInvoice(result.invoices[0]!, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it("preserves an explicit attention contact without incorporating it into the buyer", async () => {
    const block = "Adresse de facturation\nRestaurant témoin\nÀ l’attention de Mme Alice Exemple\n14 rue Fictive";
    const { result } = await extract(`${block}\n44000 Exemple`, "Restaurant témoin");
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("accepted");
  });

  it("retains repeated full recipient rows from flattened labelled address blocks", async () => {
    const block = "Facturé à:\nRestaurant témoin\nRestaurant témoin\n14 rue Fictive";
    const { result, calls } = await extract(`Destinataire:\n${block}`, "Facturé à : Restaurant témoin\n14 rue Fictive");
    const actual = result.invoices[0]!;
    expect(calls).toBe(1);
    expect(actual.buyer.name?.evidence).toContainEqual({ page: 1, text: block });
    expect(assessInvoice(actual, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });

  it.each([
    "Restaurant témoin\nRestaurant témoin\nMme Alice Exemple",
    "Restaurant témoin\nRestaurant",
    "Restaurant témoin\nRestaurant témoin | Restaurant témoin",
    "Restaurant témoin\nRestaurant témoin  Restaurant témoin",
  ])("does not discard a different, partial or unlabelled recipient observation: %s", async (recipients) => {
    const block = `Facturé à:\n${recipients}\n14 rue Fictive`;
    const { result, calls } = await extract(block, "Facturé à : Restaurant témoin\n14 rue Fictive");
    expect(calls).toBe(2);
    expect(result.invoices[0]?.buyer.name?.evidence).toContainEqual({ page: 1, text: block });
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("indeterminate");
  });

  it("uses a full image billing observation obtained on the bounded retry", async () => {
    const { result, calls } = await extract("", "Restaurant témoin", "Facturé à : Restaurant témoin\n14 rue Fictive");
    expect(calls).toBe(2);
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("accepted");
  });

  it("leaves an image-only narrowed identity indeterminate after recovery", async () => {
    const { result, calls } = await extract("", "Restaurant témoin");
    expect(calls).toBe(2);
    expect(assessInvoice(result.invoices[0]!, identity).status).toBe("indeterminate");
  });

  it.each([
    "client qui accepte ces conditions reçoit un reçu.\nLes modalités figurent dans le contrat.",
    "acheteur doit vérifier les informations de commande.\nLes modalités figurent dans le contrat.",
  ])("does not turn continuation-page prose into billing evidence: %s", async (prose) => {
    const quote = "Facturé à : Restaurant témoin\n14 rue Fictive";
    const result = await extractInvoices(source, {
      trustedIdentity: identity,
      readPdf: async () => [{ page: 1, text: quote, image: null }, { page: 2, text: prose, image: null }],
      renderPage: async () => { throw new Error("Legal prose is not a new billing observation"); },
      infer: async () => ({ complete: true, processedPages: [1, 2], invoices: [invoice(quote, { pages: [1, 2] })] }),
    });
    expect(result.invoices[0]?.buyer.name?.evidence).toEqual([{ page: 1, text: quote }]);
    expect(assessInvoice(result.invoices[0]!, identity)).toMatchObject({ status: "accepted", lines: [{ status: "ready" }] });
  });
});
