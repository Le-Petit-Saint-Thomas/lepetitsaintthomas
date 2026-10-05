import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keys } from "../../../../../libs/mercurial/auth/keys";

let logs: string[];
beforeEach(() => {
  logs = [];
  vi.stubEnv(
    "NEON_AUTH_BASE_URL",
    "https://synthetic.neonauth.example/neondb/auth",
  );
  vi.stubEnv(
    "NEON_AUTH_COOKIE_SECRET",
    "synthetic-cookie-secret-at-least-thirty-two-characters",
  );
  vi.stubEnv("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com");
  vi.stubEnv("MERCURIAL_URL", "https://mercurial.example.test");
  vi.stubEnv("SKIP_ENV_VALIDATION", "false");
  vi.spyOn(console, "error").mockImplementation((...values) =>
    logs.push(JSON.stringify(values)),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test.each([
  "PRIVATE_INVALID_URL",
  "https://user:PRIVATE_PASSWORD@synthetic.example/auth",
  "http://synthetic.example/auth?token=PRIVATE_QUERY",
])(
  "une configuration invalide ferme l’accès sans transmettre son contenu: %s",
  (url) => {
    vi.stubEnv("NEON_AUTH_BASE_URL", url);
    let rejected: unknown;
    try {
      keys();
    } catch (error) {
      rejected = error;
    }
    expect(rejected).toBeInstanceOf(Error);
    expect(JSON.stringify(rejected)).not.toContain("PRIVATE_");
    expect(logs.join("\n")).not.toContain("PRIVATE_");
  },
);

test("la lecture des sessions gérées n’exige pas les credentials Google ou de l’ancien serveur", () => {
  for (const name of [
    "BETTER_AUTH_URL",
    "BETTER_AUTH_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
  ])
    vi.stubEnv(name, undefined);
  expect(keys().NEON_AUTH_BASE_URL).toBe(
    "https://synthetic.neonauth.example/neondb/auth",
  );
});

test.each(["development", "test"])(
  "autorise seulement l’origine HTTP de loopback en %s",
  (mode) => {
    vi.stubEnv("NODE_ENV", mode);
    for (const origin of [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "http://[::1]:3000",
    ]) {
      vi.stubEnv("MERCURIAL_URL", origin);
      expect(keys().MERCURIAL_URL).toBe(origin);
    }
    for (const origin of [
      "http://outside.example.test",
      "http://0.0.0.0:3000",
      "https://mercurial.example.test/private",
      "https://user:PRIVATE_PASSWORD@mercurial.example.test",
      "https://mercurial.example.test/?PRIVATE_QUERY",
    ]) {
      vi.stubEnv("MERCURIAL_URL", origin);
      expect(() => keys()).toThrow();
    }
    expect(logs.join("\n")).not.toContain("PRIVATE_");
  },
);

test.each(["production", undefined])(
  "exige HTTPS en production ou sans mode explicite: %s",
  (mode) => {
    vi.stubEnv("NODE_ENV", mode);
    vi.stubEnv("MERCURIAL_URL", "http://localhost:3000");
    expect(() => keys()).toThrow();
  },
);
