import { afterEach, expect, it, vi } from "vitest";
import * as data from "../mercurial/data";
import { ExtractionError } from "../extraction/errors";
import { syntheticInvoice } from "../test-fixtures/mercurial";
import { drainImports, processNextImport } from "./index";

vi.mock("server-only", () => ({}));
vi.mock("../auth-api", () => ({ requireApiSession: vi.fn() }));

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const context = { userId: "synthetic-member", establishmentId: "synthetic-tenant" };

// PostgreSQL is the only external boundary. Keep claim/update/rollback behavior
// in this fake; separate service tests qualify the real SQL and tenant fences.
function queue(size = 1, options: { claimLatency?: number; commitLatency?: number; releaseFence?: boolean; priorAttempts?: number } = {}) {
  let now = 0;
  vi.spyOn(Date, "now").mockImplementation(() => now);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const rows = Array.from({ length: size }, (_, i) => ({
    id: `synthetic-task-${i}`, documentId: `synthetic-document-${i}`,
    status: "queued", documentStatus: "queued", attempts: options.priorAttempts ?? 0,
    revision: 0, leaseToken: null as string | null, leaseUntil: null as number | null,
    lastErrorCode: null as string | null, nextAttemptAt: 0, issues: [] as string[],
  }));
  const initial = structuredClone(rows);
  const invoices: unknown[] = [];
  let claimQueries = 0;
  let current: (typeof rows)[number] | undefined;
  const tx = {
    $queryRaw: async (parts: TemplateStringsArray, ...values: unknown[]) => {
      const sql = parts.join("?");
      if (!sql.includes("attempts=attempts+1")) return [];
      claimQueries++;
      current = rows.find(row => row.status === "queued" && row.nextAttemptAt <= now && row.attempts < 3);
      if (!current) return [];
      current.status = "processing";
      current.attempts++;
      current.revision++;
      current.leaseToken = values[0] as string;
      current.leaseUntil = now + Number(values[1]);
      return [{ id: current.id, documentId: current.documentId, attempts: current.attempts, revision: current.revision }];
    },
    $executeRaw: async (parts: TemplateStringsArray) => {
      if (!current || (options.releaseFence === false && parts.join("?").includes("attempts=attempts-1"))) return 0;
      current.revision++;
      if (parts.join("?").includes("attempts=attempts-1")) {
        current.attempts--;
        current.status = "queued";
        current.leaseToken = null;
        current.leaseUntil = null;
      }
      return 1;
    },
    mercurialDocument: {
      findFirstOrThrow: async () => ({ id: current!.documentId, contentHash: "0".repeat(64), storageLocator: "synthetic-private" }),
      update: async ({ data: values }: { data: Record<string, unknown> }) => {
        current!.documentStatus = String(values.status);
        if (values.issues) current!.issues = values.issues as string[];
        if (values.status === "processing") now += options.claimLatency ?? 0;
      },
    },
    mercurialDocumentOrigin: { findMany: async () => [] },
    mercurialImportTask: {
      count: async ({ where }: { where: { status: string | { in: string[] }; documentId?: { in: string[] } } }) => rows.filter(row =>
        (typeof where.status === "string" ? row.status === where.status : where.status.in.includes(row.status))
        && (!where.documentId || where.documentId.in.includes(row.documentId))).length,
      update: async ({ data: values }: { data: Record<string, unknown> }) => {
        Object.assign(current!, values);
        if (values.nextAttemptAt instanceof Date) current!.nextAttemptAt = values.nextAttemptAt.getTime();
        return { ...current!, establishmentId: context.establishmentId };
      },
    },
    mercurialInvoice: { findMany: async () => [], create: async ({ data: values }: { data: unknown }) => { invoices.push(values); } },
    mercurialInvoiceLine: { create: async () => {} },
  };
  vi.spyOn(data, "withMercurialTransaction").mockImplementation(async (_context, operation) => {
    const before = structuredClone(rows), claimsBefore = claimQueries;
    try {
      const result = await operation(tx as never);
      if (claimQueries > claimsBefore) now += options.commitLatency ?? 0;
      return result;
    } catch (error) {
      rows.splice(0, rows.length, ...before);
      current = rows.find(row => row.id === current?.id);
      throw error;
    }
  });
  const extract = async (source: { id: string }) => ({
    documentId: source.id, complete: true, pageCount: 1, issues: [],
    invoices: [syntheticInvoice({ documentId: source.id, kind: "non_invoice" })],
  });
  return { rows, initial, invoices, extract, advance: (elapsed: number) => { now += elapsed; }, claimQueries: () => claimQueries };
}

// Removing admission reproduces the diagnosed [14000, 1, 1, 1] budgets and
// consumes an attempt on each of four durable queue items.
it("leaves a 50-second drain untouched instead of spending retries on deadline tails", async () => {
  const fixture = queue(4);
  const budgets: number[] = [];
  const result = await drainImports(context, { budgetMs: 50_000, extract: async (_source, options) => {
    budgets.push(options!.timeBudgetMs!);
    fixture.advance(options!.timeBudgetMs!);
    throw new ExtractionError("timeout", "Synthetic deadline");
  } });
  expect(budgets).toEqual([]);
  expect(result).toEqual({ processed: 0, pending: 4, suspended: false });
  expect(fixture.claimQueries()).toBe(0);
  expect(fixture.rows).toEqual(fixture.initial);
});

it.each([0, -1, 1, 240_000, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
  "does not claim a direct worker with an invalid or insufficient %s ms budget", async timeLimitMs => {
    const fixture = queue();
    expect(await processNextImport(context, { timeLimitMs, extract: fixture.extract })).toBeNull();
    expect(fixture.claimQueries()).toBe(0);
    expect(fixture.rows).toEqual(fixture.initial);
    expect(fixture.invoices).toEqual([]);
  },
);

it.each([50_000, 935_999, 2_015_999, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
  "retains queue state when a drain cannot reserve a full extraction with %s ms", async budgetMs => {
    const fixture = queue();
    expect(await drainImports(context, { budgetMs, extract: fixture.extract })).toEqual({ processed: 0, pending: 1, suspended: false });
    expect(fixture.claimQueries()).toBe(0);
    expect(fixture.rows).toEqual(fixture.initial);
  },
);

it.each([0, -1, 240_000, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
  "retains an invalid or insufficient worker override in a sufficient drain: %s ms", async timeLimitMs => {
    const fixture = queue();
    expect(await drainImports(context, { budgetMs: 2_100_000, timeLimitMs, extract: fixture.extract })).toEqual({ processed: 0, pending: 1, suspended: false });
    expect(fixture.claimQueries()).toBe(0);
    expect(fixture.rows).toEqual(fixture.initial);
  },
);

it.each([undefined, 2_016_000, 2_040_000])("gives an admitted drain the full extraction window with budget %s", async budgetMs => {
  const fixture = queue();
  let budget: number | undefined;
  expect(await drainImports(context, { budgetMs, extract: async (source, options) => {
    budget = options?.timeBudgetMs;
    return fixture.extract(source);
  } })).toEqual({ processed: 1, pending: 0, suspended: false });
  expect(budget).toBe(1_980_000);
  expect(fixture.rows[0]).toMatchObject({ status: "completed", documentStatus: "completed", attempts: 1, leaseToken: null, leaseUntil: null });
  expect(fixture.invoices).toHaveLength(1);
});

it("keeps the claim lease valid through slow serial extraction and persistence", async () => {
  const fixture = queue();
  expect(await drainImports(context, { budgetMs: 2_100_000, extract: async (source, options) => {
    expect(options!.timeBudgetMs).toBe(1_980_000);
    fixture.advance(1_880_000);
    expect(fixture.rows[0]!.leaseUntil).toBeGreaterThan(Date.now());
    return fixture.extract(source);
  } })).toEqual({ processed: 1, pending: 0, suspended: false });
  expect(fixture.rows[0]).toMatchObject({ status: "completed", documentStatus: "completed", attempts: 1, leaseToken: null, leaseUntil: null });
  expect(fixture.invoices).toHaveLength(1);
});

it("stops before a deadline tail after completing two full extractions", async () => {
  const fixture = queue(3);
  const budgets: number[] = [];
  expect(await drainImports(context, { budgetMs: 4_100_000, extract: async (source, options) => {
    budgets.push(options!.timeBudgetMs!);
    fixture.advance(1_980_000);
    return fixture.extract(source);
  } })).toEqual({ processed: 2, pending: 1, suspended: false });
  expect(budgets).toEqual([1_980_000, 1_980_000]);
  expect(fixture.rows.map(row => row.attempts)).toEqual([1, 1, 0]);
  expect(fixture.rows[2]).toEqual(fixture.initial[2]);
});

it.each([0, 2])("rolls back a claim that exhausts admission without consuming prior attempts %i", async priorAttempts => {
  const fixture = queue(1, { claimLatency: 2_005_000, priorAttempts });
  expect(await processNextImport(context, { extract: fixture.extract })).toBeNull();
  expect(fixture.rows).toEqual(fixture.initial);
  expect(fixture.invoices).toEqual([]);
});

it("refunds an unstarted attempt when setup exhausts the extraction window", async () => {
  const fixture = queue();
  expect(await processNextImport(context, { get extract() { fixture.advance(24_001); return fixture.extract; } })).toBeNull();
  expect(fixture.rows[0]).toMatchObject({ status: "queued", documentStatus: "queued", attempts: 0, lastErrorCode: null, nextAttemptAt: 0, leaseToken: null, leaseUntil: null });
  expect(fixture.invoices).toEqual([]);
});

it("refunds only the unstarted attempt if admission expires while the claim commits", async () => {
  const fixture = queue(1, { commitLatency: 24_001, priorAttempts: 2 });
  expect(await processNextImport(context, { extract: fixture.extract })).toBeNull();
  expect(fixture.rows[0]).toMatchObject({ status: "queued", documentStatus: "queued", attempts: 2, lastErrorCode: null, nextAttemptAt: 0, leaseToken: null, leaseUntil: null });
  expect(fixture.invoices).toEqual([]);
});

it("preserves a prior failure and backoff when refunding an unstarted attempt", async () => {
  const fixture = queue(1, { commitLatency: 24_001, priorAttempts: 1 });
  Object.assign(fixture.rows[0], { lastErrorCode: "network", issues: ["network"], nextAttemptAt: -1_000 });
  expect(await processNextImport(context, { extract: fixture.extract })).toBeNull();
  expect(fixture.rows[0]).toMatchObject({ status: "queued", documentStatus: "queued", attempts: 1, lastErrorCode: "network", issues: ["network"], nextAttemptAt: -1_000, leaseToken: null, leaseUntil: null });
  expect(fixture.invoices).toEqual([]);
});

it("cannot refund an unstarted claim after losing its lease fence", async () => {
  const fixture = queue(1, { commitLatency: 24_001, priorAttempts: 2, releaseFence: false });
  expect((await processNextImport(context, { extract: fixture.extract }))?.status).toBe("processing");
  expect(fixture.rows[0]).toMatchObject({ status: "processing", documentStatus: "processing", attempts: 3, lastErrorCode: null, nextAttemptAt: 0 });
  expect(fixture.rows[0]!.leaseToken).toBeTruthy();
  expect(fixture.invoices).toEqual([]);
});

it("keeps a started timeout as a consumed attempt and aborts late extraction", async () => {
  const fixture = queue();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  let enter!: () => void;
  const entered = new Promise<void>(resolve => { enter = resolve; });
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  let signal: AbortSignal | undefined;
  const work = processNextImport(context, { extract: async (source, options) => {
    signal = options?.signal;
    enter();
    await waiting;
    return fixture.extract(source);
  } });
  await entered;
  await vi.advanceTimersByTimeAsync(2_005_000);
  expect((await work)?.status).toBe("queued");
  expect(signal?.aborted).toBe(true);
  expect(fixture.rows[0]).toMatchObject({ attempts: 1, lastErrorCode: "timeout", status: "queued", leaseToken: null, leaseUntil: null });
  release();
  await waiting;
  expect(fixture.invoices).toEqual([]);
});
