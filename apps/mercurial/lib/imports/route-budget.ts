import type { AccessContext } from "../contracts";
import { drainImports, IMPORT_DRAIN_RESERVE_MS, type ImportDependencies } from ".";
import { MercurialHttpError } from "../mercurial/http";

const ROUTE_EXIT_RESERVE_MS = 20_000;

/** Capture before authentication, upload and persistence consume request time. */
export function importRequestDeadline(maxDurationSeconds: number): number {
  return Date.now() + maxDurationSeconds * 1000 - ROUTE_EXIT_RESERVE_MS;
}

/** Parse only after authentication and before any upload/retry mutation. */
export function importProcessingMode(request: Request): "auto" | "deferred" {
  const values = new URL(request.url).searchParams.getAll("processing");
  if (!values.length) return "auto";
  if (values.length === 1 && (values[0] === "auto" || values[0] === "deferred")) return values[0];
  throw new MercurialHttpError(422, "Le mode de traitement n’est pas valide.", "invalid_processing_mode");
}

/** Called inside after(), which can start later than the response is created. */
export async function drainImportsBefore(context: AccessContext, deadline: number, options: Pick<ImportDependencies, "documentIds"> = {}): Promise<void> {
  const budgetMs = deadline - Date.now();
  if (budgetMs <= IMPORT_DRAIN_RESERVE_MS) return;
  await drainImports(context, { ...options, budgetMs });
}
