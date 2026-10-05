export function postgresLedgerEnabled(): boolean {
  if (process.env.INVOICE_LEDGER_BACKEND === "json") return false;
  if (process.env.INVOICE_LEDGER_BACKEND === "postgres") return true;
  if (process.env.NODE_ENV === "test") return false;
  return Boolean(process.env.DATABASE_URL);
}
