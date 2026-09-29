/**
 * Dry-run then import a local JSON ledger into PostgreSQL for one establishment.
 *
 *   pnpm ledger:migrate --establishment <id> --dry-run
 *   pnpm ledger:migrate --establishment <id>
 *
 * Demo fixtures (ledger.demo === true) are refused. Re-runs upsert by document
 * content hash and product id. Closed snapshots are copied as recorded.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { postgresLedgerEnabled } from "../lib/ledger-backend";
import { ledgerPath } from "../lib/store";
import type { Ledger } from "../lib/types";

async function main(): Promise<void> {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    process.stdout.write("Usage: pnpm ledger:migrate --establishment <id> [--file <ledger.json>] [--dry-run]\n\n--dry-run lit le JSON et affiche les compteurs sans connexion ni écriture PostgreSQL.\nSans --dry-run, importe le ledger dans la base DATABASE_URL configurée.\n");
    return;
  }
  const establishmentId = flag("--establishment") ?? process.env.ESTABLISHMENT_ID;
  const dryRun = process.argv.includes("--dry-run");
  if (!establishmentId) throw new Error("Passez --establishment <id>.");
  if (!dryRun && !postgresLedgerEnabled() && process.env.INVOICE_LEDGER_BACKEND !== "postgres") {
    throw new Error("DATABASE_URL est requis pour écrire dans PostgreSQL.");
  }
  const source = flag("--file") ?? ledgerPath();
  const ledger = JSON.parse(await readFile(path.resolve(source), "utf8")) as Ledger;
  if (ledger.demo) throw new Error("Les données de démonstration ne sont pas migrées.");
  const summary = {
    products: ledger.products.length,
    documents: ledger.documents.length,
    lines: ledger.lines.length,
    stocks: (ledger.stocks ?? []).length,
    snapshots: ledger.snapshots.length,
    repeatedQuantities: ledger.lines.filter((line) => typeof line.stockQuantity === "number").length,
  };
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  if (summary.repeatedQuantities > 0) {
    process.stdout.write("Quantités répétées sur des lignes d'achat : à vérifier, non transférées automatiquement.\n");
  }
  if (dryRun) return;
  const { persistLedger } = await import("../lib/pg-ledger");
  await persistLedger({ ...ledger, establishmentId, stocks: ledger.stocks ?? [] }, establishmentId);
  process.stdout.write(`Ledger importé pour ${establishmentId}.\n`);
}

function flag(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Migration impossible."}\n`);
  process.exitCode = 1;
});
