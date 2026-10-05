import { logEvent, observe } from "../server-log";
import { choice, noul, TypeSafeClient, type ChoiceQuestion, type NoulQuestion } from "@typesafe-ai/sdk";
import {
  STRUCTURE_NONE,
  STRUCTURE_TEXT_LIMIT,
  assembleStructuredInvoice,
  collectStructureCandidates,
  type StructureJudgment,
  type StructuredInvoiceRecovery,
} from "./structure";
import type { DocumentKind, InvoiceDocument, InvoiceLine, Product, SemanticEvidence, SourceEvidence } from "../types";

export const TYPESAFE_MISSING_KEY_ERROR = "TypeSafe (Jev) n'est pas configuré : définissez TYPESAFE_API_KEY côté serveur.";
export const TYPESAFE_UNAVAILABLE_ERROR = "TypeSafe (Jev) est indisponible : l'adaptateur n'a pas pu démarrer.";
export const TYPESAFE_STRUCTURE_ERROR = "TypeSafe (Jev) n'a pas pu reconstituer les lignes de facture.";

let client: TypeSafeClient | undefined;
let testClientOverride: TypeSafeClient | null | undefined;

export function setTypeSafeClientForTests(override: TypeSafeClient | null | undefined): void {
  testClientOverride = override;
  client = undefined;
}

function getClient(): TypeSafeClient | null {
  if (testClientOverride !== undefined) return testClientOverride;
  if (!process.env.TYPESAFE_API_KEY?.trim()) return null;
  try {
    return client ??= new TypeSafeClient({
      apiKey: process.env.TYPESAFE_API_KEY,
      defaultModel: "jev-latest",
      timeout: 30_000,
      retry: { maxRetries: 2 }, // Preserve the legacy SDK retry policy, unlike shadow calls.
      logLevel: "off", // SDK debug logging includes private invoice bodies.
    });
  } catch (error) {
    logEvent("ai.judgment", { outcome: "failed", reason: "typesafe_unavailable", error });
    return null;
  }
}

export async function requireTypeSafeClient(): Promise<TypeSafeClient> {
  if (testClientOverride !== undefined) {
    if (!testClientOverride) throw Object.assign(new Error(TYPESAFE_MISSING_KEY_ERROR), { code: "TYPESAFE_MISSING" });
    return testClientOverride;
  }
  if (!process.env.TYPESAFE_API_KEY?.trim()) throw Object.assign(new Error(TYPESAFE_MISSING_KEY_ERROR), { code: "TYPESAFE_MISSING" });
  const client = await getClient();
  if (!client) throw Object.assign(new Error(TYPESAFE_UNAVAILABLE_ERROR), { code: "TYPESAFE_UNAVAILABLE" });
  return client;
}

export async function classifyWithTypeSafe(text: string): Promise<{
  kind?: DocumentKind;
  evidence?: SemanticEvidence;
}> {
  const client = await getClient();
  if (!client) return {};
  try {
    const response = await observe("ai.judgment", { stage: "classification" }, () => client.systemOne({
      state: { extracted_text: text.slice(0, 80_000) },
      questions: {
        document_kind: choice(
          "Classe ce document selon les éléments explicitement visibles dans le texte extrait. Ne suppose pas qu'un document est une facture si les preuves sont insuffisantes.",
          {
            invoice: "Facture d'achat avec lignes, montants ou TVA.",
            credit_note: "Avoir ou note de crédit qui corrige ou annule une facture.",
            quote: "Devis, pro forma ou proposition non facturée.",
            statement: "Relevé ou état de compte sans nouvelle facture détaillée.",
            delivery_note: "Bon de livraison, même s'il imprime des quantités ou des prix sans preuve de facturation.",
            order: "Bon de commande ou confirmation de commande non facturée.",
            dunning: "Relance ou rappel d'impayé qui cite une facture existante.",
            price_list: "Tarif, mercuriale ou catalogue de prix sans facture d'achat.",
            invoice_notice: "Notification ou lien vers une facture, sans pièce facturée ni lignes d'achat dans le message.",
            membership: "Cotisation ou adhésion, sans marchandise valorisable.",
            irrelevant: "Document sans achat exploitable.",
            unknown: "Les preuves sont insuffisantes ou contradictoires.",
          },
        ),
        has_purchase_evidence: noul(
          "Le texte fournit-il une preuve suffisante d'un achat facturé, avec au moins une ligne et un montant ?",
          { true: "Une facture d'achat est explicitement étayée.", false: "La preuve est absente, ambiguë ou concerne un autre document." },
        ),
      },
    }));
    const kind = response.answers.document_kind;
    const purchase = response.answers.has_purchase_evidence?.noul ?? 0;
    const confidence = kind?.confidence ?? 0;
    const selectedKind = kind?.choice;
    const accepted = confidence >= 0.62 && selectedKind && (selectedKind !== "invoice" || purchase >= 0.72);
    return {
      kind: accepted ? selectedKind : "unknown",
      evidence: {
        provider: "typesafe",
        model: response.model,
        confidence,
        probabilities: kind?.probabilities,
        questions: { has_purchase_evidence: purchase },
      },
    };
  } catch {
    return {};
  }
}

export async function verifyLineWithTypeSafe(line: InvoiceLine, sourceText: string): Promise<SemanticEvidence | undefined> {
  const client = await getClient();
  if (!client) return undefined;
  try {
    const response = await observe("ai.judgment", { stage: "verification" }, () => client.systemOne({
      state: {
        source_text: sourceText.slice(0, 80_000),
        // Domain interfaces contain optional fields; serialize just as the SDK wire payload does.
        extracted_line: JSON.parse(JSON.stringify(line)),
      },
      questions: {
        line_supported: noul(
          "La ligne extraite est-elle explicitement supportée par une ligne d'achat dans le texte source ?",
          { true: "La ligne, sa description et ses montants sont étayés.", false: "La ligne est absente, inventée ou prise dans un bloc non pertinent." },
        ),
        packaging_sufficient: noul(
          "Les éléments de conditionnement et d'unité suffisent-ils pour convertir le prix de façon déterministe sans deviner ?",
          { true: "Le nombre, le contenu et l'unité de base sont explicites.", false: "Un élément est absent, contradictoire ou ambigu." },
        ),
      },
    }));
    const supported = response.answers.line_supported?.noul ?? 0;
    const packaging = response.answers.packaging_sufficient?.noul ?? 0;
    return {
      provider: "typesafe",
      model: response.model,
      questions: { line_supported: supported, packaging_sufficient: packaging },
      confidence: Math.max(supported, packaging),
    };
  } catch {
    return undefined;
  }
}

export async function matchProductWithTypeSafe(line: InvoiceLine, products: Product[]): Promise<{
  productId?: string;
  evidence?: SemanticEvidence;
}> {
  const client = await getClient();
  if (!client || products.length === 0) return {};
  try {
    const response = await observe("ai.judgment", { stage: "matching" }, () => client.systemOne({
      state: {
        supplier_description: line.originalDescription,
        ...(line.supplier === undefined ? {} : { supplier: line.supplier }),
        candidates: products.map((product) => ({ id: product.id, name: product.name, aliases: product.aliases, unit: product.unit })),
      },
      questions: {
        product_match: choice(
          "Choisis le produit du catalogue qui correspond à la description fournisseur, ou none si aucun candidat n'est suffisamment étayé.",
          Object.fromEntries([
            ["none", "Aucun candidat sûr; ne pas rattacher automatiquement."],
            ...products.map((product) => [product.id, `Même produit que ${product.name}; les alias et l'unité sont compatibles.`]),
          ]),
        ),
      },
    }));
    const answer = response.answers.product_match;
    const confidence = answer?.confidence ?? 0;
    const selected = answer?.choice;
    const productId = selected && selected !== "none" && confidence >= 0.72 ? selected : undefined;
    return {
      productId,
      evidence: {
        provider: "typesafe",
        model: response.model,
        confidence,
        probabilities: answer?.probabilities,
      },
    };
  } catch {
    return {};
  }
}

function noneCriteria(label: string): Record<string, string> {
  return { [STRUCTURE_NONE]: label };
}

function numberCriteria(row: { numbers: Array<{ id: string; raw: string; value: number; kind: string }> }): Record<string, string> {
  return {
    ...Object.fromEntries(row.numbers.map((number) => [number.id, `${number.raw} (${number.kind === "amount" ? "montant" : "quantité"})`])),
    ...noneCriteria("Aucun de ces nombres n'est étayé pour ce rôle."),
  };
}

export async function structureInvoiceWithTypeSafe(
  text: string,
  document: Partial<InvoiceDocument> & { evidenceSource?: SourceEvidence["source"] },
): Promise<StructuredInvoiceRecovery> {
  const client = await requireTypeSafeClient();
  const candidates = collectStructureCandidates(text);
  const evidenceSource = document.evidenceSource ?? "ocr";
  if (candidates.rows.length === 0 && candidates.suppliers.length === 0 && candidates.dates.length === 0 && candidates.amounts.length === 0) {
    return { lines: [] };
  }

  const questions: Record<string, ChoiceQuestion | NoulQuestion> = {};
  for (const row of candidates.rows) {
    questions[`row_${row.id}_purchase`] = noul(
      {
        question: `La ligne ${row.id} est-elle une ligne d'achat facturée (produit, quantité et prix), explicitement supportée par le texte ?`,
        row: row.text,
      },
      {
        true: "C'est une ligne de marchandise ou de prestation facturée, avec une quantité et un montant visibles.",
        false: "En-tête, total, TVA, adresse, mention légale, tarif, ou ligne trop ambiguë pour être copiée.",
      },
    );
    questions[`row_${row.id}_role`] = choice(
      `Quel rôle a la ligne ${row.id} dans la facture ?`,
      {
        product: "Ligne de marchandise ou de prestation facturée.",
        fee: "Frais, transport, consigne, acompte, arrondi ou gratuité.",
        total: "Total HT, TVA, TTC ou net à payer.",
        other: "En-tête, adresse, mention légale, tarif ou ligne hors achat.",
      },
    );
    if (row.packaging.length > 0) {
      questions[`row_${row.id}_packaging`] = choice(
        `Quel candidat est le conditionnement / calibre de la ligne ${row.id} ? Copie un span du texte, n'invente pas une taille.`,
        {
          ...Object.fromEntries(row.packaging.map((item) => [item.id, item.raw])),
          ...noneCriteria("Aucun conditionnement n'est étayé."),
        },
      );
    }
    if (row.numbers.length > 0) {
      questions[`row_${row.id}_qty`] = choice(
        `Quel nombre de la ligne ${row.id} est la quantité facturée ? Ne choisis un millésime (19xx/20xx) ou un prix que s'il est vraiment la quantité.`,
        numberCriteria(row),
      );
      questions[`row_${row.id}_unit_price_ht`] = choice(
        `Quel nombre de la ligne ${row.id} est le prix unitaire HT ? Ignore les pourcentages de TVA.`,
        numberCriteria(row),
      );
      questions[`row_${row.id}_line_ht`] = choice(
        `Quel nombre de la ligne ${row.id} est le montant HT de la ligne ?`,
        numberCriteria(row),
      );
    }
  }
  if (candidates.suppliers.length > 0) {
    questions.supplier = choice(
      "Quel candidat est l'émetteur / fournisseur de la facture, copié tel quel ? Pas le client.",
      {
        ...Object.fromEntries(candidates.suppliers.map((item) => [item.id, item.raw])),
        ...noneCriteria("Aucun candidat n'est un fournisseur étayé."),
      },
    );
  }
  if (candidates.dates.length > 0) {
    questions.invoice_date = choice(
      "Quelle date est la date de facture ? Ignore échéance, livraison et commande.",
      {
        ...Object.fromEntries(candidates.dates.map((item) => [item.id, item.iso ?? item.raw])),
        ...noneCriteria("Aucune date de facture n'est étayée."),
      },
    );
  }
  if (candidates.amounts.length > 0) {
    const amountCriteria = {
      ...Object.fromEntries(candidates.amounts.map((item) => [item.id, item.raw])),
      ...noneCriteria("Aucun de ces montants n'est le total demandé."),
    };
    questions.total_ht = choice("Quel montant est le total HT du document ?", amountCriteria);
    questions.total_vat = choice("Quel montant est le total TVA du document ?", amountCriteria);
    questions.total_ttc = choice("Quel montant est le total TTC ou net à payer ?", amountCriteria);
  }

  try {
    const response = await observe("ai.judgment", { stage: "structure" }, () => client.systemOne({
      state: JSON.parse(JSON.stringify({
        extracted_text: candidates.text.slice(0, STRUCTURE_TEXT_LIMIT),
        candidate_rows: candidates.rows,
        supplier_candidates: candidates.suppliers,
        date_candidates: candidates.dates,
        amount_candidates: candidates.amounts,
      })),
      questions,
    }));
    const answers = response.answers;
    const pick = (id: string) => {
      const answer = answers[id];
      return answer?.type === "choice" ? answer : undefined;
    };
    const judgment: StructureJudgment = {
      purchaseNoul: {},
      roleChoice: {},
      quantityChoice: {},
      packagingChoice: {},
      unitPriceChoice: {},
      lineHtChoice: {},
      supplier: pick("supplier"),
      invoiceDate: pick("invoice_date"),
      totalHt: pick("total_ht"),
      totalVat: pick("total_vat"),
      totalTtc: pick("total_ttc"),
      model: response.model,
    };
    for (const row of candidates.rows) {
      const purchase = answers[`row_${row.id}_purchase`];
      judgment.purchaseNoul[row.id] = purchase?.type === "noul" ? purchase.noul ?? 0 : 0;
      judgment.roleChoice[row.id] = pick(`row_${row.id}_role`) ?? {};
      judgment.quantityChoice[row.id] = pick(`row_${row.id}_qty`) ?? {};
      judgment.packagingChoice[row.id] = pick(`row_${row.id}_packaging`) ?? {};
      judgment.unitPriceChoice[row.id] = pick(`row_${row.id}_unit_price_ht`) ?? {};
      judgment.lineHtChoice[row.id] = pick(`row_${row.id}_line_ht`) ?? {};
    }
    return assembleStructuredInvoice({
      candidates,
      judgment,
      document,
      evidenceSource,
    });
  } catch (error) {
    if (error instanceof Error && (error.message === TYPESAFE_MISSING_KEY_ERROR || error.message === TYPESAFE_UNAVAILABLE_ERROR)) throw error;
    throw new Error(TYPESAFE_STRUCTURE_ERROR, { cause: error });
  }
}
