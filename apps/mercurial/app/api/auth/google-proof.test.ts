import { createHmac, randomBytes } from "node:crypto";
import { expect, test } from "vitest";

import * as proof from "../../../../../libs/mercurial/auth/google-proof";
const now = Date.UTC(2026, 9, 6, 0, 0, 0);
const config = {
  secret: "synthetic-neon-cookie-secret-at-least-thirty-two-characters",
  origin: "https://mercurial.synthetic.example",
  issuer: "https://synthetic.neonauth.example/neondb/auth",
};
const binding = {
  userId: "synthetic-neon-user-id",
  sessionId: "synthetic-neon-session-id",
  sessionToken: "synthetic-managed-session-token-not-an-otp-proof",
  googleSubject: "synthetic-google-subject",
  email: "Google.User@synthetic.example",
  expiresAt: new Date(now + 24 * 60 * 60 * 1000),
};

function oauthState() {
  return { state: randomBytes(32).toString("base64url"), nonce: randomBytes(32).toString("base64url"),
    verifier: randomBytes(32).toString("base64url"), returnTo: "/inventory?view=count" };
}
function changeCookiePart(cookie: string, part: number): string {
  const fields = cookie.split(".");
  const value = Buffer.from(fields[part]!, "base64url");
  value[0] = value[0]! ^ 1;
  fields[part] = value.toString("base64url");
  return fields.join(".");
}

test("a Google proof admits its managed session and denies replay on an OTP-created token", () => {
  const cookie = proof.issueGoogleSessionProof(binding, config, now);
  expect(proof.verifyGoogleSessionProof(cookie, binding, config, now + 1)).toBe(true);
  expect(proof.verifyGoogleSessionProof(cookie, { ...binding, sessionToken: "synthetic-email-otp-token" }, config, now + 1)).toBe(false);
});

test.each([
  { userId: "other-neon-user" },
  { sessionId: "other-neon-session" },
  { sessionToken: "other-neon-session-token" },
  { googleSubject: "other-google-subject" },
  { email: "other@synthetic.example" },
])("Google proof cannot be transplanted to different managed identity fields: %j", (change) => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof(binding, config, now);
  expect(helper.verifyGoogleSessionProof(cookie, { ...binding, ...change }, config, now + 1)).toBe(false);
});

test.each([
  { secret: "different-synthetic-neon-cookie-secret-at-least-thirty-two-characters" },
  { origin: "https://other.synthetic.example" },
  { issuer: "https://synthetic.neonauth.example/other-branch/auth" },
])("Google proof cannot cross keys, origins or Neon branches: %j", (change) => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof(binding, config, now);
  expect(helper.verifyGoogleSessionProof(cookie, binding, { ...config, ...change }, now + 1)).toBe(false);
});

test("Google proof normalizes email and canonical origins without losing issuer paths", () => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof({ ...binding, email: " GOOGLE.User@SYNTHETIC.EXAMPLE " },
    { ...config, origin: "https://MERCURIAL.synthetic.example:443/" }, now);
  expect(helper.verifyGoogleSessionProof(cookie, { ...binding, email: "google.user@synthetic.example" }, config, now)).toBe(true);
  expect(helper.verifyGoogleSessionProof(cookie, binding, { ...config, issuer: "https://synthetic.neonauth.example/" }, now)).toBe(false);
});

test("Google proof ends exactly at the managed session expiry", () => {
  const helper = proof;
  const short = { ...binding, expiresAt: new Date(now + 1000) };
  const cookie = helper.issueGoogleSessionProof(short, config, now);
  expect(helper.verifyGoogleSessionProof(cookie, short, config, now + 999)).toBe(true);
  expect(helper.verifyGoogleSessionProof(cookie, short, config, now + 1000)).toBe(false);
  expect(helper.verifyGoogleSessionProof(cookie, { ...short, expiresAt: new Date(now) }, config, now + 1)).toBe(false);
});

test("managed expiry extension cannot extend an issued proof past its original seven-day cap", () => {
  const helper = proof;
  const long = { ...binding, expiresAt: new Date(now + 8 * 24 * 60 * 60 * 1000) };
  const cookie = helper.issueGoogleSessionProof(long, config, now);
  const refreshed = { ...long, expiresAt: new Date(now + 30 * 24 * 60 * 60 * 1000) };
  expect(helper.verifyGoogleSessionProof(cookie, refreshed, config, now + 7 * 24 * 60 * 60 * 1000 - 1)).toBe(true);
  expect(helper.verifyGoogleSessionProof(cookie, refreshed, config, now + 7 * 24 * 60 * 60 * 1000)).toBe(false);
});

test("future-issued proofs are denied instead of creating a clock-skew authorization window", () => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof(binding, config, now + 1);
  expect(helper.verifyGoogleSessionProof(cookie, binding, config, now)).toBe(false);
});

test("proof payload and signature tampering fail authentication", () => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof(binding, config, now);
  expect(helper.verifyGoogleSessionProof(changeCookiePart(cookie, 1), binding, config, now)).toBe(false);
  expect(helper.verifyGoogleSessionProof(changeCookiePart(cookie, 2), binding, config, now)).toBe(false);
});

test("Neon SDK's raw cookie secret cannot directly authenticate a Google proof", () => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof(binding, config, now);
  const parts = cookie.split(".");
  parts[2] = createHmac("sha256", config.secret).update(`${parts[0]}.${parts[1]}`).digest("base64url");
  expect(helper.verifyGoogleSessionProof(parts.join("."), binding, config, now)).toBe(false);
});

test("a readable proof payload never exposes the raw managed session token", () => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof(binding, config, now);
  const payload = Buffer.from(cookie.split(".")[1]!, "base64url").toString("utf8");
  expect(payload).not.toContain(binding.sessionToken);
  expect(helper.verifyGoogleSessionProof(cookie, { ...binding, sessionToken: `${binding.sessionToken}x` }, config, now)).toBe(false);
});

test.each([undefined, "", "not-a-cookie", "gsp1..", "gsp1.AAAA.AAAA", "x".repeat(4097)])("malformed or oversized proofs fail closed: %j", (cookie) => {
  expect(proof.verifyGoogleSessionProof(cookie, binding, config, now)).toBe(false);
});

test("noncanonical proof encodings and trailing fields fail closed", () => {
  const helper = proof;
  const cookie = helper.issueGoogleSessionProof(binding, config, now);
  expect(helper.verifyGoogleSessionProof(`${cookie}=`, binding, config, now)).toBe(false);
  expect(helper.verifyGoogleSessionProof(`${cookie}.extra`, binding, config, now)).toBe(false);
});

test.each([
  { sessionToken: "" }, { sessionToken: "x".repeat(16_385) }, { userId: "" },
  { googleSubject: "subject\u0000PRIVATE_ID" }, { email: "invalid-email" },
  { expiresAt: new Date(Number.NaN) }, { expiresAt: new Date(now) },
])("invalid managed bindings cannot mint a proof: %j", (change) => {
  expect(() => proof.issueGoogleSessionProof({ ...binding, ...change }, config, now)).toThrow(Error);
});

test("an OAuth state cookie retains PKCE secrets and rejects modified ciphertext", () => {
  const state = oauthState();
  const cookie = proof.sealGoogleOAuthState(state, config, now);
  expect(proof.openGoogleOAuthState(cookie, config, now + 1)).toEqual(state);
  const parts = cookie.split(".");
  const bytes = Buffer.from(parts[2]!, "base64url");
  bytes[0] = bytes[0]! ^ 1;
  parts[2] = bytes.toString("base64url");
  expect(proof.openGoogleOAuthState(parts.join("."), config, now + 1)).toBeNull();
});

test("sealing the same OAuth state twice uses independent authenticated encryption", () => {
  const helper = proof;
  const state = oauthState();
  const first = helper.sealGoogleOAuthState(state, config, now);
  const second = helper.sealGoogleOAuthState(state, config, now);
  expect(first).not.toBe(second);
  expect(helper.openGoogleOAuthState(first, config, now)?.verifier).toBe(state.verifier);
  expect(helper.openGoogleOAuthState(second, config, now)?.nonce).toBe(state.nonce);
});

test("OAuth state cookies do not disclose PKCE verifier or nonce in decoded wire fields", () => {
  const helper = proof;
  const state = oauthState();
  const cookie = helper.sealGoogleOAuthState(state, config, now);
  const decoded = cookie.split(".").slice(1).map((part) => Buffer.from(part, "base64url").toString("utf8")).join("");
  expect(decoded).not.toContain(state.verifier);
  expect(decoded).not.toContain(state.nonce);
});

test.each([
  { secret: "different-synthetic-neon-cookie-secret-at-least-thirty-two-characters" },
  { origin: "https://other.synthetic.example" },
  { issuer: "https://synthetic.neonauth.example/other-branch/auth" },
])("OAuth PKCE state cannot cross keys, origins or issuers: %j", (change) => {
  const helper = proof;
  const cookie = helper.sealGoogleOAuthState(oauthState(), config, now);
  expect(helper.openGoogleOAuthState(cookie, { ...config, ...change }, now)).toBeNull();
});

test("OAuth state expires at ten minutes and denies future-issued state", () => {
  const helper = proof;
  const state = oauthState();
  const cookie = helper.sealGoogleOAuthState(state, config, now);
  expect(helper.openGoogleOAuthState(cookie, config, now + 600_000 - 1)).toEqual(state);
  expect(helper.openGoogleOAuthState(cookie, config, now + 600_000)).toBeNull();
  expect(helper.openGoogleOAuthState(cookie, config, now - 1)).toBeNull();
});

test("OAuth IV, ciphertext and authentication tag modifications are denied", () => {
  const helper = proof;
  const cookie = helper.sealGoogleOAuthState(oauthState(), config, now);
  for (const part of [1, 2, 3]) expect(helper.openGoogleOAuthState(changeCookiePart(cookie, part), config, now)).toBeNull();
});

test("cookie purposes cannot be substituted for each other", () => {
  const helper = proof;
  const proofCookie = helper.issueGoogleSessionProof(binding, config, now);
  const stateCookie = helper.sealGoogleOAuthState(oauthState(), config, now);
  expect(helper.openGoogleOAuthState(proofCookie, config, now)).toBeNull();
  expect(helper.verifyGoogleSessionProof(stateCookie, binding, config, now)).toBe(false);
});

test.each([undefined, "", "plain-state", "gos1.AAAA.AAAA.AAAA", "x".repeat(4097)])("malformed OAuth cookies fail closed: %j", (cookie) => {
  expect(proof.openGoogleOAuthState(cookie, config, now)).toBeNull();
});

test.each([
  "https://other.example", "//other.example", "/\\other.example", "/path\u0000", "/path\r\n",
  "/%2Fevil", "/%2f%2fother.example", "/%5cother.example", "/%0d%0aLocation:other", "/%252f%252fother.example", "/" + "x".repeat(2048),
])("unsafe returnTo cannot be sealed into OAuth state: %j", (returnTo) => {
  expect(() => proof.sealGoogleOAuthState({ ...oauthState(), returnTo }, config, now)).toThrow(Error);
});

test.each(["state", "nonce", "verifier"] as const)("OAuth %s requires canonical base64url encoding of 32 bytes", (field) => {
  const helper = proof;
  for (const value of ["", "x", randomBytes(31).toString("base64url"), `${randomBytes(32).toString("base64url")}=`, "x".repeat(1000)]) {
    expect(() => helper.sealGoogleOAuthState({ ...oauthState(), [field]: value }, config, now)).toThrow(Error);
  }
});

test("extra OAuth state fields cannot be preserved as trusted callback state", () => {
  expect(() => proof.sealGoogleOAuthState({ ...oauthState(), untrusted: "PRIVATE_INJECTED_VALUE" } as proof.GoogleOAuthState, config, now)).toThrow(Error);
});

test("OAuth state accepts the flow's bounded 2048-byte relative return path", () => {
  const state = { ...oauthState(), returnTo: "/" + "x".repeat(2047) };
  const cookie = proof.sealGoogleOAuthState(state, config, now);
  expect(proof.openGoogleOAuthState(cookie, config, now)?.returnTo).toBe(state.returnTo);
});

test("a source URL inside a same-origin return query is preserved safely", () => {
  const state = { ...oauthState(), returnTo: "/inventory?source=https%3A%2F%2Fexample.test%2Fsource" };
  const cookie = proof.sealGoogleOAuthState(state, config, now);
  expect(proof.openGoogleOAuthState(cookie, config, now)?.returnTo).toBe("/inventory?source=https%3A%2F%2Fexample.test%2Fsource");
});

test("malformed Unicode cannot make distinct secret or session-token strings hash to the same bytes", () => {
  expect(() => proof.issueGoogleSessionProof({ ...binding, sessionToken: binding.sessionToken + "\ud800" }, config, now)).toThrow(Error);
  expect(() => proof.issueGoogleSessionProof(binding, { ...config, secret: config.secret + "\ud800" }, now)).toThrow(Error);
});

test("invalid or overflowing clocks cannot mint apparently usable auth state", () => {
  for (const clock of [Number.NaN, Number.POSITIVE_INFINITY, -1, Number.MAX_SAFE_INTEGER]) {
    expect(() => proof.sealGoogleOAuthState(oauthState(), config, clock)).toThrow(Error);
    expect(proof.openGoogleOAuthState("malformed", config, clock)).toBeNull();
    expect(proof.verifyGoogleSessionProof("malformed", binding, config, clock)).toBe(false);
  }
});

test("invalid cryptographic configuration produces generic errors without secret diagnostics", () => {
  const helper = proof;
  for (const changed of [
    { secret: "PRIVATE_SECRET" }, { origin: "https://user:PRIVATE_PASSWORD@mercurial.synthetic.example" },
    { origin: `${config.origin}/PRIVATE_PATH` }, { issuer: `${config.issuer}?PRIVATE_QUERY=secret` },
  ]) {
    const invalid = { ...config, ...changed };
    let failure: unknown;
    try { helper.issueGoogleSessionProof(binding, invalid, now); } catch (error) { failure = error; }
    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).not.toContain("PRIVATE_");
    expect(helper.verifyGoogleSessionProof("malformed", binding, invalid, now)).toBe(false);
    expect(helper.openGoogleOAuthState("malformed", invalid, now)).toBeNull();
  }
});
