import { afterEach, describe, expect, test } from "vitest";
import { postgresLedgerEnabled } from "./ledger-backend";

const originalBackend = process.env.INVOICE_LEDGER_BACKEND;
const originalDatabaseUrl = process.env.DATABASE_URL;

afterEach(() => {
  if (originalBackend === undefined) delete process.env.INVOICE_LEDGER_BACKEND;
  else process.env.INVOICE_LEDGER_BACKEND = originalBackend;
  if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = originalDatabaseUrl;
});

describe("postgresLedgerEnabled", () => {
  test("reste sur JSON pendant les tests même si DATABASE_URL est défini", () => {
    delete process.env.INVOICE_LEDGER_BACKEND;
    process.env.DATABASE_URL = "postgresql://postgres@localhost/invoice";
    expect(postgresLedgerEnabled()).toBe(false);
  });

  test("INVOICE_LEDGER_BACKEND=json force le JSON", () => {
    process.env.INVOICE_LEDGER_BACKEND = "json";
    process.env.DATABASE_URL = "postgresql://postgres@localhost/invoice";
    expect(postgresLedgerEnabled()).toBe(false);
  });

  test("INVOICE_LEDGER_BACKEND=postgres active PostgreSQL", () => {
    process.env.INVOICE_LEDGER_BACKEND = "postgres";
    delete process.env.DATABASE_URL;
    expect(postgresLedgerEnabled()).toBe(true);
  });
});
