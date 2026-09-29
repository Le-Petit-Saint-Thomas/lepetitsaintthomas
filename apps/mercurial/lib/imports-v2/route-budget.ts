import type { AccessContext } from "../contracts";
import { drainImports, IMPORT_DRAIN_RESERVE_MS } from ".";

const ROUTE_EXIT_RESERVE_MS = 20_000;

/** Capture before authentication, upload and persistence consume request time. */
export function importRequestDeadline(maxDurationSeconds: number): number {
  return Date.now() + maxDurationSeconds * 1000 - ROUTE_EXIT_RESERVE_MS;
}

/** Called inside after(), which can start later than the response is created. */
export async function drainImportsBefore(context: AccessContext, deadline: number): Promise<void> {
  const budgetMs = deadline - Date.now();
  if (budgetMs <= IMPORT_DRAIN_RESERVE_MS) return;
  await drainImports(context, { budgetMs });
}
