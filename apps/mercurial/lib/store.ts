import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInitialLedger, createSeedLedger } from "./fixtures";
import { postgresLedgerEnabled } from "./ledger-backend";
import type { Ledger } from "./types";
import { logEvent, logRef, setLogContext } from "./server-log";

const defaultStorageRoot = path.join(process.cwd(), ".local", "invoice-tracker");

export function storageRoot(): string {
  const configured = process.env.INVOICE_TRACKER_STORAGE;
  return configured ? path.resolve(configured) : defaultStorageRoot;
}

export function ledgerPath(): string {
  return path.join(storageRoot(), "ledger.json");
}

export async function ensureStorage(): Promise<void> {
  await mkdir(path.join(storageRoot(), "documents"), { recursive: true });
}

function hydrateLedger(ledger: Ledger): Ledger {
  return {
    ...ledger,
    timezone: ledger.timezone ?? "Europe/Paris",
    currency: ledger.currency ?? "EUR",
    historyMonths: ledger.historyMonths ?? 12,
    stocks: ledger.stocks ?? [],
    suppliers: ledger.suppliers ?? [],
    alerts: ledger.alerts ?? [],
    snapshots: ledger.snapshots ?? [],
    imports: ledger.imports ?? [],
    products: ledger.products ?? [],
    documents: ledger.documents ?? [],
    lines: ledger.lines ?? [],
  };
}

function requirePostgresUserId(userId: string | undefined): string {
  if (!userId) {
    throw new Error("Un identifiant utilisateur est requis pour le ledger PostgreSQL.");
  }
  return userId;
}

/** Raised when every optimistic retry lost a race with another writer. */
export class LedgerConflictError extends Error {
  constructor(message = "Écriture concurrente détectée : le ledger a changé, réessayez.") {
    super(message);
    this.name = "LedgerConflictError";
  }
}

/** How many times an establishment mutation re-applies on top of a newer revision. */
export const LEDGER_MUTATION_MAX_ATTEMPTS = 8;

/**
 * Outcome of one mutation attempt. `write: false` lets read-like mutations
 * (for example matching with nothing eligible) skip the persistence step.
 */
export type LedgerMutation<T> = { result: T; write?: boolean };

/**
 * Applies one establishment-scoped change to the freshest ledger. The mutator
 * may run several times, so it must only depend on the ledger it receives and
 * stay idempotent for repeated attempts.
 */
export type LedgerMutator<T> = (ledger: Ledger) => LedgerMutation<T> | Promise<LedgerMutation<T>>;

async function readPostgresLedger(userId: string): Promise<Ledger> {
  const { ensureEstablishmentForUser, loadLedgerRecord } = await import("./pg-ledger");
  const establishmentId = await ensureEstablishmentForUser(userId);
  setLogContext({ tenantRef: logRef(establishmentId) });
  const existing = await loadLedgerRecord(establishmentId);
  if (existing) return hydrateLedger(existing.ledger);
  return hydrateLedger({ ...createInitialLedger(), establishmentId });
}

async function readLedgerFile(fallback: () => Ledger): Promise<Ledger> {
  try {
    const raw = await readFile(ledgerPath(), "utf8");
    return hydrateLedger(JSON.parse(raw) as Ledger);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code !== "ENOENT") throw error;
    return fallback();
  }
}

/** Read path for the UI and exports: a fresh JSON root shows example data. Postgres never seeds demo. */
export async function readLedger(userId?: string): Promise<Ledger> {
  if (postgresLedgerEnabled()) return readPostgresLedger(requirePostgresUserId(userId));
  return readLedgerFile(createSeedLedger);
}

/**
 * Read path for mutations: a fresh storage root starts from the catalogue
 * alone, so demo documents and prices never get written into real data.
 */
export async function readLedgerForWrite(userId?: string): Promise<Ledger> {
  if (postgresLedgerEnabled()) return readPostgresLedger(requirePostgresUserId(userId));
  return readLedgerFile(createInitialLedger);
}

export async function writeLedger(ledger: Ledger, userId?: string): Promise<void> {
  const hydrated = hydrateLedger(ledger);
  if (postgresLedgerEnabled()) {
    const { ensureEstablishmentForUser, persistLedger } = await import("./pg-ledger");
    const establishmentId = await ensureEstablishmentForUser(requirePostgresUserId(userId));
    await persistLedger({ ...hydrated, demo: Boolean(hydrated.demo) }, establishmentId);
    return;
  }
  await ensureStorage();
  const tempPath = `${ledgerPath()}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(hydrated, null, 2)}\n`, "utf8");
  await rename(tempPath, ledgerPath());
}

/** Serializes JSON mutations per storage root so overlapping writes cannot interleave. */
const storageLocks = new Map<string, Promise<unknown>>();

function withStorageLock<T>(key: string, work: () => Promise<T>): Promise<T> {
  const previous = storageLocks.get(key) ?? Promise.resolve();
  const current = previous.then(work, work);
  const settled = current.then(
    () => undefined,
    () => undefined,
  );
  storageLocks.set(key, settled);
  void settled.then(() => {
    if (storageLocks.get(key) === settled) storageLocks.delete(key);
  });
  return current;
}

function retryDelay(attempt: number): Promise<void> {
  const backoff = Math.min(5 * 2 ** attempt, 40);
  const jitter = Math.floor(Math.random() * 10);
  return new Promise((resolve) => setTimeout(resolve, backoff + jitter));
}

/**
 * Establishment-scoped mutation contract. Postgres writers retry against the
 * freshest revision until their change is applied on top of concurrent work;
 * the JSON fallback serializes mutations in-process. Use this for every
 * application write; `writeLedger` replaces the whole payload and is reserved
 * for migrations.
 */
export async function mutateLedger<T>(userId: string | undefined, mutate: LedgerMutator<T>): Promise<{ ledger: Ledger; result: T }> {
  if (postgresLedgerEnabled()) return mutatePostgresLedger(requirePostgresUserId(userId), mutate);
  return withStorageLock(storageRoot(), async () => {
    const ledger = await readLedgerForWrite(userId);
    const outcome = await mutate(ledger);
    if (outcome.write !== false) await writeLedger(ledger, userId);
    return { ledger, result: outcome.result };
  });
}

async function mutatePostgresLedger<T>(userId: string, mutate: LedgerMutator<T>): Promise<{ ledger: Ledger; result: T }> {
  const { LEDGER_ROW_ABSENT, createLedgerRecord, ensureEstablishmentForUser, loadLedgerRecord, persistLedgerIfRevision } = await import("./pg-ledger");
  const establishmentId = await ensureEstablishmentForUser(userId);
  setLogContext({ tenantRef: logRef(establishmentId) });
  for (let attempt = 0; attempt < LEDGER_MUTATION_MAX_ATTEMPTS; attempt += 1) {
    const record = await loadLedgerRecord(establishmentId);
    const ledger = hydrateLedger(record ? record.ledger : { ...createInitialLedger(), establishmentId });
    const outcome = await mutate(ledger);
    if (outcome.write === false) return { ledger, result: outcome.result };
    const expectedRevision = record?.revision ?? LEDGER_ROW_ABSENT;
    const written = expectedRevision === LEDGER_ROW_ABSENT
      ? await createLedgerRecord(ledger, establishmentId)
      : await persistLedgerIfRevision(ledger, establishmentId, expectedRevision);
    if (written) return { ledger, result: outcome.result };
    logEvent("ledger.conflict", { outcome: "conflict", stage: "mutation", reason: "revision_conflict", attempt: attempt + 1 });
    await retryDelay(attempt);
  }
  const error = new LedgerConflictError();
  logEvent("ledger.conflict", { outcome: "failed", stage: "mutation", reason: "revision_conflict", attempt: LEDGER_MUTATION_MAX_ATTEMPTS, error });
  throw error;
}

export async function mutateLedgerConditionally<T>(
  predicate: (ledger: Ledger) => boolean,
  mutation: (ledger: Ledger) => T,
  userId?: string,
): Promise<{ applied: boolean; ledger: Ledger; value?: T }> {
  const { ledger, result } = await mutateLedger<{ applied: boolean; value?: T }>(userId, (current) => {
    if (!predicate(current)) return { result: { applied: false as const }, write: false };
    return { result: { applied: true as const, value: mutation(current) } };
  });
  return result.applied ? { applied: true, ledger, value: result.value } : { applied: false, ledger };
}

export async function mutateRetryableDocument<T>(
  documentId: string,
  mutation: (ledger: Ledger) => T,
  userId?: string,
  guard: (ledger: Ledger) => boolean = () => true,
): Promise<{ applied: boolean; ledger: Ledger; value?: T }> {
  return mutateLedgerConditionally((ledger) => {
    const document = ledger.documents.find((candidate) => candidate.id === documentId);
    return Boolean(document && (document.status === "failed" || document.status === "review") && guard(ledger));
  }, mutation, userId);
}

export function contentHash(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

export async function storeDocument(data: Buffer, hash: string, _filename: string): Promise<string> {
  await ensureStorage();
  // Keep storage references opaque: original mailbox filenames are local metadata,
  // never part of a path that can leak through an export or API payload.
  const storedFilename = `${hash}.pdf`;
  const absolutePath = path.join(storageRoot(), "documents", storedFilename);
  try {
    await readFile(absolutePath);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : undefined;
    if (code !== "ENOENT") throw error;
    await writeFile(absolutePath, data, { flag: "wx" });
  }
  return path.join("documents", storedFilename);
}

export function absoluteStoragePath(relativePath: string): string {
  const root = storageRoot();
  const absolute = path.resolve(root, relativePath);
  if (!absolute.startsWith(`${root}${path.sep}`)) {
    throw new Error("Invalid private storage path");
  }
  return absolute;
}
