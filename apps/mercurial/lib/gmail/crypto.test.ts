import { afterEach, describe, expect, test } from "vitest";
import { decryptMailboxToken, encryptMailboxToken, hashOAuthState } from "./crypto";

const originalKey = process.env.GMAIL_TOKEN_ENCRYPTION_KEY;

afterEach(() => {
  if (originalKey === undefined) delete process.env.GMAIL_TOKEN_ENCRYPTION_KEY;
  else process.env.GMAIL_TOKEN_ENCRYPTION_KEY = originalKey;
});

describe("chiffrement des jetons Gmail", () => {
  test("ne conserve pas le jeton en clair et refuse une altération", () => {
    process.env.GMAIL_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const encrypted = encryptMailboxToken("synthetic-access-token");
    expect(encrypted).not.toContain("synthetic-access-token");
    expect(decryptMailboxToken(encrypted)).toBe("synthetic-access-token");
    expect(() => decryptMailboxToken(`${encrypted}x`)).toThrow();
  });

  test("dérive un hash d'état sans exposer l'état OAuth", () => {
    expect(hashOAuthState("synthetic-state")).toMatch(/^[0-9a-f]{64}$/u);
    expect(hashOAuthState("synthetic-state")).not.toContain("synthetic-state");
  });
});
