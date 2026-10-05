import { TypeSafeClient, type ChoiceResponse, type NoulResponse, type SystemOneRequest } from "@typesafe-ai/sdk";
import type { StructureCandidates } from "./structure";

/** Exercise the real SDK at its HTTP boundary, without credentials or network access. */
export function mockTypeSafeClient(answer: (request: SystemOneRequest) => unknown | Promise<unknown>): TypeSafeClient {
  return new TypeSafeClient({
    apiKey: "synthetic-key", logLevel: "off", retry: { maxRetries: 0 },
    fetch: async (_url, init) => Response.json(await answer(JSON.parse(String(init?.body)))),
  });
}

export const FLATTENED_OCR_INVOICE = "FACTURE n° FAC-OCR-12 Date de facture : 12/03/2026 SAS MOULIN DU VAL Farine T65 25 kg 4 12,40 49,60 Huile olive 5 L 1 8,90 8,90 Total HT 58,50 TVA 7,51 Total TTC 66,01";

export function flattenedInvoiceTypeSafeMock(): TypeSafeClient {
  return mockTypeSafeClient(({ questions, state }) => {
    const candidates = state as {
      candidate_rows?: StructureCandidates["rows"];
      supplier_candidates?: StructureCandidates["suppliers"];
      date_candidates?: StructureCandidates["dates"];
      amount_candidates?: StructureCandidates["amounts"];
    };
    const answers: Record<string, ChoiceResponse | NoulResponse> = {};
    const pick = (id: string, selected: string, confidence = 0.93) => {
      const question = questions[id];
      if (question?.type !== "choice") return;
      answers[id] = { type: "choice", choice: selected, confidence,
        probabilities: Object.fromEntries(Object.keys(question.criteria).map((key) => [key, Number(key === selected)])) };
    };
    const rate = (id: string, value: number) => { answers[id] = { type: "noul", noul: value }; };
    for (const id of Object.keys(questions)) {
      if (id === "document_kind") pick(id, "invoice", 0.94);
      else if (["has_purchase_evidence", "line_supported", "packaging_sufficient"].includes(id)) rate(id, 0.9);
      else if (id === "product_match") pick(id, "none", 0.9);
    }
    for (const row of candidates.candidate_rows ?? []) {
      const farine = /farine t65/i.test(row.text);
      const huile = /huile olive/i.test(row.text);
      rate(`row_${row.id}_purchase`, farine || huile ? 0.95 : 0.04);
      pick(`row_${row.id}_role`, farine || huile ? "product" : "other", 0.9);
      if (!farine && !huile) continue;
      const number = (raw: string) => row.numbers.find((n) => n.raw === raw)?.id ?? "none";
      const pack = (raw: string) => row.packaging.find((p) => p.raw.toLocaleLowerCase("fr-FR").includes(raw))?.id ?? "none";
      pick(`row_${row.id}_qty`, number(farine ? "4" : "1"));
      pick(`row_${row.id}_packaging`, pack(farine ? "25" : "5"));
      pick(`row_${row.id}_unit_price_ht`, number(farine ? "12,40" : "8,90"));
      pick(`row_${row.id}_line_ht`, number(farine ? "49,60" : "8,90"));
    }
    const supplier = candidates.supplier_candidates?.find((item) => /moulin du val/i.test(item.raw));
    if (supplier) pick("supplier", supplier.id, 0.9);
    const date = candidates.date_candidates?.find((item) => (item.iso ?? item.raw) === "2026-03-12");
    if (date) pick("invoice_date", date.id, 0.9);
    for (const [id, value] of [["total_ht", 58.5], ["total_vat", 7.51], ["total_ttc", 66.01]] as const) {
      const amount = candidates.amount_candidates?.find((item) => item.value === value);
      if (amount) pick(id, amount.id, 0.9);
    }
    return { model: "jev-latest", answers, usage: { input_tokens: 1, output_tokens: 1 } };
  });
}
