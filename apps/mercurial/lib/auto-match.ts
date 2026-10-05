import { observe } from "./server-log";
import { createProductFromLine, findCompatibleProduct, productNameFromDescription, shouldAutoCreateProduct } from "./catalogue";
import { matchProductDeterministically } from "./matching";
import { LEDGER_MUTATION_MAX_ATTEMPTS, LedgerConflictError, mutateLedgerConditionally, readLedgerForWrite } from "./store";
import { isShadowEvidence } from "./acceptance";
import type { InvoiceLine, Ledger, Product, SemanticEvidence } from "./types";

/**
 * Policy A+B: TypeSafe autonomous matching with labels. No human matching queue.
 *
 * Thresholds (kept in tests):
 * - Deterministic unique catalogue label: confidence 1, attach productId.
 * - TypeSafe `product_match` attaches only when confidence >= 0.72
 *   (same gate as `matchProductWithTypeSafe`).
 * - Matching never approves extraction or clears a review reason.
 * - Auto-create only from already-confirmed legacy lines. Review lines may
 *   attach an existing product, but cannot create authoritative catalogue entries.
 * - Shadow evidence is ineligible regardless of its status.
 * - Physical stock on `ledger.stocks` is never written here.
 */
export const TYPESAFE_PRODUCT_MATCH_MIN_CONFIDENCE = 0.72;
export const AUTO_MATCH_BATCH_LIMIT = 200;
export const AUTO_MATCH_TYPESAFE_BUDGET = 16;
export const AUTO_MATCH_CONCURRENCY = 4;

export type AutoMatchSummary = {
  processed: number;
  matched: number;
  created: number;
  confirmed: number;
  remaining: number;
};

export type ProductMatcher = (
  line: InvoiceLine,
  products: Product[],
) => Promise<{ productId?: string; evidence?: SemanticEvidence }>;

export async function autoMatchLedger(
  ledger: Ledger,
  options: {
    matchProduct?: ProductMatcher;
    concurrency?: number;
    limit?: number;
    typeSafeBudget?: number;
    now?: Date;
  } = {},
): Promise<AutoMatchSummary> {
  const now = options.now ?? new Date();
  const limit = options.limit ?? AUTO_MATCH_BATCH_LIMIT;
  const typeSafeBudget = options.typeSafeBudget ?? AUTO_MATCH_TYPESAFE_BUDGET;
  const concurrency = options.concurrency ?? AUTO_MATCH_CONCURRENCY;
  const batch = ledger.lines.filter((line) => isEligibleLine(line, ledger)).slice(0, limit);

  let matched = 0;
  let created = 0;
  const confirmed = 0; // Kept in the API summary; matching is no longer approval.
  const pending: InvoiceLine[] = [];

  for (const line of batch) {
    const deterministic = matchProductDeterministically(line, ledger.products);
    if (attachExisting(line, deterministic, { provider: "deterministic", confidence: 1 })) {
      matched += 1;
      continue;
    }
    pending.push(line);
  }

  const unmatchedAfterTypeSafe: InvoiceLine[] = [];
  if (options.matchProduct && pending.length > 0) {
    const budget = pending.slice(0, typeSafeBudget);
    const overflow = pending.slice(typeSafeBudget);
    const answers = await mapPool(budget, concurrency, (line) => options.matchProduct!(line, ledger.products));
    for (const [index, line] of budget.entries()) {
      const answer = answers[index] ?? {};
      const product = answer.productId ? ledger.products.find((candidate) => candidate.id === answer.productId) : undefined;
      const confidence = answer.evidence?.confidence ?? 0;
      if (product && confidence >= TYPESAFE_PRODUCT_MATCH_MIN_CONFIDENCE && attachExisting(line, product, answer.evidence)) {
        matched += 1;
      } else {
        unmatchedAfterTypeSafe.push(line);
      }
    }
    unmatchedAfterTypeSafe.push(...overflow);
  } else {
    unmatchedAfterTypeSafe.push(...pending);
  }

  for (const line of unmatchedAfterTypeSafe) {
    const createdProduct = autoCreateOrReuse(line, ledger.products, now);
    if (!createdProduct) continue;
    if (createdProduct.created) {
      ledger.products.push(createdProduct.product);
      created += 1;
    } else {
      matched += 1;
    }
    attachExisting(line, createdProduct.product, { provider: "deterministic", confidence: 1 });
  }

  return {
    processed: batch.length,
    matched,
    created,
    confirmed,
    remaining: ledger.lines.filter((line) => isEligibleLine(line, ledger)).length,
  };
}

export async function attachProductAutonomously(
  line: InvoiceLine,
  products: Product[],
  options: { matchProduct?: ProductMatcher; now?: Date } = {},
): Promise<Product | undefined> {
  const working: Ledger = {
    version: 1,
    products,
    documents: [],
    lines: [line],
    stocks: [],
    snapshots: [],
    imports: [],
  };
  await autoMatchLedger(working, { matchProduct: options.matchProduct, now: options.now, limit: 1, typeSafeBudget: 1, concurrency: 1 });
  const created = working.products.filter((product) => !products.some((existing) => existing.id === product.id));
  for (const product of created) products.push(product);
  return line.productId ? products.find((product) => product.id === line.productId) : undefined;
}

export async function matchEstablishmentLedger(
  userId?: string,
  options: { matchProduct?: ProductMatcher } = {},
): Promise<AutoMatchSummary> {
  return observe("ledger.match", { stage: "matching" }, async () => {
  for (let attempt = 0; attempt < LEDGER_MUTATION_MAX_ATTEMPTS; attempt += 1) {
    const ledger = await readLedgerForWrite(userId);
    const expectedLedger = JSON.stringify(ledger);
    const summary = await autoMatchLedger(ledger, options);
    if (summary.processed === 0) return summary;
    const committed = await mutateLedgerConditionally(
      (current) => JSON.stringify(current) === expectedLedger,
      (current) => Object.assign(current, ledger),
      userId,
    );
    if (committed.applied) return summary;
  }
  throw new LedgerConflictError();
  }, (summary) => ({ outcome: "success", counts: summary }));
}

export async function matchConnectedMailboxLedgers(
  options: { matchProduct?: ProductMatcher } = {},
): Promise<{ users: number; summaries: AutoMatchSummary[] }> {
  const { postgresLedgerEnabled } = await import("./ledger-backend");
  if (!postgresLedgerEnabled()) {
    return { users: 1, summaries: [await matchEstablishmentLedger(undefined, options)] };
  }
  const { database } = await import("@lpst/mercurial-database");
  const rows = await database.gmailConnection.findMany({
    where: { status: "connected" },
    select: { userId: true },
    distinct: ["userId"],
  });
  const summaries: AutoMatchSummary[] = [];
  for (const row of rows) {
    summaries.push(await matchEstablishmentLedger(row.userId, options));
  }
  return { users: rows.length, summaries };
}

function isEligibleLine(line: InvoiceLine, ledger: Ledger): boolean {
  if (isShadowEvidence(line)) return false;
  if (line.status === "rejected" || line.status === "failed") return false;
  if (line.excludedFromValuation) return false;
  if (line.feeKind && line.feeKind !== "product") return false;
  const document = ledger.documents.find((candidate) => candidate.id === line.documentId);
  if (isShadowEvidence(document) || document?.status === "rejected" || document?.status === "failed") return false;
  if (document && document.kind !== "invoice") return false;
  if (document?.duplicateExcluded) return false;
  const product = line.productId ? ledger.products.find((candidate) => candidate.id === line.productId) : undefined;
  if (product) return false;
  return true;
}

function attachExisting(line: InvoiceLine, product: Product | undefined, evidence?: SemanticEvidence): boolean {
  if (!product) return false;
  if (line.normalizedUnit && product.unit !== line.normalizedUnit) return false;
  line.productId = product.id;
  if (evidence) {
    line.ai = { ...line.ai, ...evidence, questions: { ...line.ai?.questions, ...evidence.questions } };
  }
  return true;
}

function autoCreateOrReuse(line: InvoiceLine, products: Product[], now: Date): { product: Product; created: boolean } | undefined {
  if (line.status !== "confirmed" || line.reviewReason || isShadowEvidence(line)) return undefined;
  if (!shouldAutoCreateProduct(line) || !line.normalizedUnit) return undefined;
  const name = productNameFromDescription(line.originalDescription);
  if (!name) return undefined;
  const compatible = findCompatibleProduct(name, line.normalizedUnit, products);
  if (compatible.length > 1) return undefined;
  if (compatible.length === 1) return { product: compatible[0], created: false };
  const created = createProductFromLine(line, now);
  return created ? { product: created, created: true } : undefined;
}

async function mapPool<T, R>(items: T[], concurrency: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  if (items.length === 0) return [];
  const results: R[] = new Array(items.length);
  let next = 0;
  async function run(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index] as T);
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), items.length) }, () => run()));
  return results;
}
