import { afterEach, describe, expect, test, vi } from "vitest";
import { daysForHistoryMonths, gmailConfig, gmailCronSecret, gmailHistoryQuery, gmailInitialSyncDays, sanitizeOAuthRedirectPath } from "./config";

afterEach(() => {
  delete process.env.GMAIL_INITIAL_SYNC_DAYS;
  delete process.env.GMAIL_CRON_SECRET;
  delete process.env.CRON_SECRET;
  vi.unstubAllEnvs();
});

describe("fenêtre et secret Gmail", () => {
  test("keeps the Gmail callback on Mercurial when managed auth has another origin", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic-client");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-secret");
    vi.stubEnv("MERCURIAL_URL", "https://mercurial.lepetitsaintthomas.com");
    vi.stubEnv("NEON_AUTH_BASE_URL", "https://synthetic.neonauth.example/auth");
    vi.stubEnv("BETTER_AUTH_URL", "https://retired.example");
    vi.stubEnv("GMAIL_OAUTH_REDIRECT_URI", "");
    expect(gmailConfig("https://internal.example/api/cron/mailboxes").redirectURI)
      .toBe("https://mercurial.lepetitsaintthomas.com/api/mailboxes/google/callback");
  });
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

test.each(["/\t/untrusted.example", "/\r\n/untrusted.example", "/\n/untrusted.example"])(
  "rejects control characters that URL parsing can turn into a foreign origin: %j",
  (path) => {
    const sanitized = sanitizeOAuthRedirectPath(path);
    expect(sanitized).toBe("/");
    expect(new URL(sanitized, "https://mercurial.example.test").origin).toBe("https://mercurial.example.test");
  },
);

test.each(["/?view=parametres", "/?view=boites-mail&query=some%20value"])(
  "preserves a valid relative return path and query: %s",
  (path) => expect(sanitizeOAuthRedirectPath(path)).toBe(path),
);
