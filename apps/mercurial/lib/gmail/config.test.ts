import { afterEach, describe, expect, test } from "vitest";
import { daysForHistoryMonths, gmailCronSecret, gmailHistoryQuery, gmailInitialSyncDays } from "./config";

afterEach(() => {
  delete process.env.GMAIL_INITIAL_SYNC_DAYS;
  delete process.env.GMAIL_CRON_SECRET;
  delete process.env.CRON_SECRET;
});

describe("fenêtre et secret Gmail", () => {
  test("par défaut analyse 12 mois et accepte 8/18/24", () => {
    expect(gmailInitialSyncDays()).toBe(daysForHistoryMonths(12));
    expect(daysForHistoryMonths(12)).toBeGreaterThan(360);
    expect(daysForHistoryMonths(24)).toBeGreaterThan(700);
    expect(gmailHistoryQuery({ days: 365 })).toContain("newer_than:365d");
    expect(gmailHistoryQuery({ days: 365 })).toContain("-in:spam");
  });

  test("aligne le cron sur CRON_SECRET si GMAIL_CRON_SECRET est absent", () => {
    process.env.CRON_SECRET = "vercel-cron";
    expect(gmailCronSecret()).toBe("vercel-cron");
    process.env.GMAIL_CRON_SECRET = "gmail-cron";
    expect(gmailCronSecret()).toBe("gmail-cron");
  });
});
