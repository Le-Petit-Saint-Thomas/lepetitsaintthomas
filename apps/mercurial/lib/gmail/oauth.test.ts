import { afterEach, describe, expect, test, vi } from "vitest";

const database = vi.hoisted(() => ({
  gmailOAuthState: {
    create: vi.fn(),
    findUnique: vi.fn(),
    deleteMany: vi.fn(),
  },
}));

vi.mock("@lpst/mercurial-database", () => ({ database }));

import { consumeGmailOAuthState, createGmailOAuthAuthorizationURL } from "./oauth";
import { GMAIL_READONLY_SCOPE } from "./config";

afterEach(() => {
  database.gmailOAuthState.create.mockReset();
  database.gmailOAuthState.findUnique.mockReset();
  database.gmailOAuthState.deleteMany.mockReset();
  database.gmailOAuthState.deleteMany.mockResolvedValue({ count: 1 });
  process.env.GOOGLE_CLIENT_ID = "synthetic-client";
  process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
  delete process.env.BETTER_AUTH_URL;
});

describe("état OAuth Gmail", () => {
  test("demande explicitement la seule portée Gmail read-only", async () => {
    process.env.GOOGLE_CLIENT_ID = "synthetic-client";
    process.env.GOOGLE_CLIENT_SECRET = "synthetic-secret";
    const url = new URL(await createGmailOAuthAuthorizationURL("user-1", "http://localhost:3000", "//evil.example"));
    expect(url.searchParams.get("scope")).toBe(GMAIL_READONLY_SCOPE);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("include_granted_scopes")).toBe("false");
    expect(url.searchParams.get("state")).toMatch(/^[A-Za-z0-9_-]{40,}$/u);
    expect(database.gmailOAuthState.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: "user-1", redirectPath: "/" }) }));
  });

  test("lie le callback à l'utilisateur et consomme l'état une seule fois", async () => {
    const state = "synthetic-state-value";
    database.gmailOAuthState.findUnique.mockResolvedValue({ id: "state-1", userId: "user-1", stateHash: "hash", redirectPath: "/factures", expiresAt: new Date(Date.now() + 30_000) });
    database.gmailOAuthState.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const first = await consumeGmailOAuthState(state);
    expect(first).toEqual({ userId: "user-1", redirectPath: "/factures" });
    await expect(consumeGmailOAuthState(state)).rejects.toThrow();
  });
});
