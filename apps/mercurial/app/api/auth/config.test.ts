import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keys } from "../../../../../libs/mercurial/auth/keys";

let logs: string[];
beforeEach(() => {
  logs = [];
  vi.stubEnv("NEON_AUTH_BASE_URL", "https://synthetic.neonauth.example/neondb/auth");
  vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "synthetic-cookie-secret-at-least-thirty-two-characters");
  vi.stubEnv("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com");
  vi.stubEnv("SKIP_ENV_VALIDATION", "false");
  vi.spyOn(console, "error").mockImplementation((...values) => logs.push(JSON.stringify(values)));
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

test.each(["PRIVATE_INVALID_URL", "https://user:PRIVATE_PASSWORD@synthetic.example/auth", "http://synthetic.example/auth?token=PRIVATE_QUERY"])("une configuration invalide ferme l’accès sans transmettre son contenu: %s", (url) => {
  vi.stubEnv("NEON_AUTH_BASE_URL", url);
  let rejected: unknown;
  try { keys(); } catch (error) { rejected = error; }
  expect(rejected).toBeInstanceOf(Error);
  expect(JSON.stringify(rejected)).not.toContain("PRIVATE_");
  expect(logs.join("\n")).not.toContain("PRIVATE_");
});

test("l’authentification gérée n’exige plus les credentials de l’ancien serveur", () => {
  for (const name of ["BETTER_AUTH_URL", "BETTER_AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) vi.stubEnv(name, undefined);
  expect(keys().NEON_AUTH_BASE_URL).toBe("https://synthetic.neonauth.example/neondb/auth");
});
