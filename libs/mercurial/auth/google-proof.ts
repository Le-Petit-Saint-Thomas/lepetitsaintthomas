import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";

export const GOOGLE_SESSION_PROOF_COOKIE = "__Host-mercurial.google_session";
export const GOOGLE_STATE_COOKIE = "__Host-mercurial.google_state";

export type GoogleProofConfig = { secret: string; origin: string; issuer: string };
export type GoogleSessionBinding = {
  userId: string;
  sessionId: string;
  sessionToken: string;
  googleSubject: string;
  email: string;
  expiresAt: Date;
};
export type GoogleOAuthState = { state: string; nonce: string; verifier: string; returnTo: string };

const PROOF_PREFIX = "gsp1";
const STATE_PREFIX = "gos1";
const PROOF_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const STATE_LIFETIME_MS = 10 * 60 * 1000;
const MAX_COOKIE_BYTES = 4096;
const MAX_PAYLOAD_BYTES = 3000;
const CONTROL = /[\u0000-\u001f\u007f]/u;
function fail(): never { throw new Error("Invalid Google proof input"); }

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function exactFields(value: unknown, fields: readonly string[]): value is Record<string, unknown> {
  return record(value) && Object.keys(value).length === fields.length && fields.every((field) => Object.hasOwn(value, field));
}
function clock(now: number): void {
  if (!Number.isSafeInteger(now) || now < 0 || !Number.isSafeInteger(now + PROOF_LIFETIME_MS)) fail();
}
function text(value: unknown, maxBytes: number): value is string {
  return typeof value === "string" && value.length > 0 && value.trim() === value
    && !CONTROL.test(value) && Buffer.byteLength(value, "utf8") <= maxBytes
    && Buffer.from(value, "utf8").toString("utf8") === value;
}
function canonicalConfig(config: GoogleProofConfig): GoogleProofConfig {
  if (!record(config) || typeof config.secret !== "string" || config.secret.length < 32
    || Buffer.byteLength(config.secret, "utf8") > 4096 || Buffer.from(config.secret, "utf8").toString("utf8") !== config.secret
    || !text(config.origin, 1024) || !text(config.issuer, 1024)) fail();
  const origin = new URL(config.origin);
  const issuer = new URL(config.issuer);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if ((origin.protocol !== "https:" && !(origin.protocol === "http:" && local))
    || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash
    || (issuer.protocol !== "https:" && !(issuer.protocol === "http:" && issuer.origin === origin.origin && local)) || issuer.username || issuer.password || issuer.search || issuer.hash) fail();
  return { secret: config.secret, origin: origin.origin, issuer: issuer.href };
}
function purposeKey(config: GoogleProofConfig, purpose: "session-proof" | "oauth-state"): Buffer {
  // Neither purpose uses the raw authentication key, and they never share a signing key.
  return Buffer.from(hkdfSync("sha256", config.secret, "mercurial/google-auth/v1", `mercurial/google-auth/${purpose}/v1`, 32));
}
function decode(value: unknown, maximum: number, exact?: number): Buffer {
  if (typeof value !== "string" || value.length > Math.ceil(maximum * 4 / 3) + 4
    || !/^[A-Za-z0-9_-]+$/u.test(value)) fail();
  const bytes = Buffer.from(value, "base64url");
  if (!bytes.length || bytes.length > maximum || (exact !== undefined && bytes.length !== exact)
    || bytes.toString("base64url") !== value) fail();
  return bytes;
}
function cookieParts(value: string | undefined, prefix: string, count: number): string[] {
  if (typeof value !== "string" || value.length > MAX_COOKIE_BYTES) fail();
  const parts = value.split(".");
  if (parts.length !== count || parts[0] !== prefix) fail();
  return parts;
}
function payloadBytes(value: object): Buffer {
  const bytes = Buffer.from(JSON.stringify(value), "utf8");
  if (bytes.length > MAX_PAYLOAD_BYTES) fail();
  return bytes;
}
function parse(bytes: Buffer): unknown {
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}
function lifetime(value: Record<string, unknown>, now: number, maximum: number): boolean {
  const issuedAt = value.issuedAt;
  const expiresAt = value.expiresAt;
  return typeof issuedAt === "number" && typeof expiresAt === "number"
    && Number.isSafeInteger(issuedAt) && issuedAt >= 0 && Number.isSafeInteger(expiresAt)
    && issuedAt <= now && expiresAt > now && expiresAt > issuedAt && expiresAt - issuedAt <= maximum;
}
function sessionBinding(binding: GoogleSessionBinding) {
  if (!record(binding) || !text(binding.userId, 512) || !text(binding.sessionId, 512)
    || !text(binding.googleSubject, 512) || !text(binding.sessionToken, 16_384)
    || typeof binding.email !== "string" || CONTROL.test(binding.email)
    || !(binding.expiresAt instanceof Date) || !Number.isSafeInteger(binding.expiresAt.getTime())) fail();
  const email = binding.email.trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+$/u.test(email)) fail();
  return {
    userId: binding.userId,
    sessionId: binding.sessionId,
    googleSubject: binding.googleSubject,
    email,
    tokenSha256: createHash("sha256").update(binding.sessionToken, "utf8").digest("hex"),
    expiresAt: binding.expiresAt.getTime(),
  };
}

/** Issue only after verified Google ID-token evidence and a server-owned Neon session. */
export function issueGoogleSessionProof(binding: GoogleSessionBinding, config: GoogleProofConfig, now = Date.now()): string {
  let key: Buffer | undefined;
  try {
    clock(now);
    const canonical = canonicalConfig(config);
    const current = sessionBinding(binding);
    const expiresAt = Math.min(current.expiresAt, now + PROOF_LIFETIME_MS);
    if (expiresAt <= now || !Number.isSafeInteger(expiresAt)) fail();
    const payload = payloadBytes({
      version: 1, origin: canonical.origin, issuer: canonical.issuer,
      userId: current.userId, sessionId: current.sessionId, googleSubject: current.googleSubject,
      email: current.email, tokenSha256: current.tokenSha256, issuedAt: now, expiresAt,
    }).toString("base64url");
    key = purposeKey(canonical, "session-proof");
    const input = `${PROOF_PREFIX}.${payload}`;
    const cookie = `${input}.${createHmac("sha256", key).update(input, "utf8").digest("base64url")}`;
    if (cookie.length > MAX_COOKIE_BYTES) fail();
    return cookie;
  } catch { throw new Error("Unable to issue Google session proof"); }
  finally { key?.fill(0); }
}

/** A Google-linked account alone never proves how the current session was created. */
export function verifyGoogleSessionProof(value: string | undefined, binding: GoogleSessionBinding, config: GoogleProofConfig, now = Date.now()): boolean {
  let key: Buffer | undefined;
  try {
    clock(now);
    const canonical = canonicalConfig(config);
    const current = sessionBinding(binding);
    if (current.expiresAt <= now) return false;
    const parts = cookieParts(value, PROOF_PREFIX, 3);
    const signature = decode(parts[2], 32, 32);
    const bytes = decode(parts[1], MAX_PAYLOAD_BYTES);
    key = purposeKey(canonical, "session-proof");
    const expected = createHmac("sha256", key).update(`${PROOF_PREFIX}.${parts[1]}`, "utf8").digest();
    if (!timingSafeEqual(signature, expected)) return false;
    const payload = parse(bytes);
    if (!exactFields(payload, ["version", "origin", "issuer", "userId", "sessionId", "googleSubject", "email", "tokenSha256", "issuedAt", "expiresAt"])
      || payload.version !== 1 || payload.origin !== canonical.origin || payload.issuer !== canonical.issuer
      || payload.userId !== current.userId || payload.sessionId !== current.sessionId
      || payload.googleSubject !== current.googleSubject || payload.email !== current.email
      || typeof payload.tokenSha256 !== "string" || !/^[a-f0-9]{64}$/u.test(payload.tokenSha256)
      || !lifetime(payload, now, PROOF_LIFETIME_MS) || (payload.expiresAt as number) > current.expiresAt) return false;
    return timingSafeEqual(Buffer.from(payload.tokenSha256, "hex"), Buffer.from(current.tokenSha256, "hex"));
  } catch { return false; }
  finally { key?.fill(0); }
}

function safeReturnTo(value: unknown, origin: string): value is string {
  if (typeof value !== "string" || value.length > 2048 || Buffer.byteLength(value, "utf8") > 2048) return false;
  let path = value;
  // Reject encoded protocol-relative paths, backslashes and control characters too.
  for (let depth = 0; depth < 5; depth++) {
    if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || CONTROL.test(path)
      || new URL(path, origin).origin !== origin) return false;
    const decoded = decodeURIComponent(path);
    if (decoded === path) return true;
    path = decoded;
  }
  return false;
}
function oauthState(value: unknown, origin: string): GoogleOAuthState {
  if (!exactFields(value, ["state", "nonce", "verifier", "returnTo"]) || !safeReturnTo(value.returnTo, origin)) fail();
  for (const field of ["state", "nonce", "verifier"] as const) decode(value[field], 32, 32);
  return { state: value.state as string, nonce: value.nonce as string, verifier: value.verifier as string, returnTo: value.returnTo };
}
function stateAdditionalData(config: GoogleProofConfig): Buffer {
  return Buffer.from(JSON.stringify(["mercurial/google-auth/oauth-state/v1", config.origin, config.issuer]), "utf8");
}

export function sealGoogleOAuthState(value: GoogleOAuthState, config: GoogleProofConfig, now = Date.now()): string {
  let key: Buffer | undefined;
  let plaintext: Buffer | undefined;
  try {
    clock(now);
    const canonical = canonicalConfig(config);
    const state = oauthState(value, canonical.origin);
    plaintext = payloadBytes({ version: 1, origin: canonical.origin, issuer: canonical.issuer,
      issuedAt: now, expiresAt: now + STATE_LIFETIME_MS, ...state });
    key = purposeKey(canonical, "oauth-state");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
    cipher.setAAD(stateAdditionalData(canonical));
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const cookie = `${STATE_PREFIX}.${iv.toString("base64url")}.${ciphertext.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}`;
    if (cookie.length > MAX_COOKIE_BYTES) fail();
    return cookie;
  } catch { throw new Error("Unable to seal Google OAuth state"); }
  finally { key?.fill(0); plaintext?.fill(0); }
}

export function openGoogleOAuthState(value: string | undefined, config: GoogleProofConfig, now = Date.now()): GoogleOAuthState | null {
  let key: Buffer | undefined;
  let plaintext: Buffer | undefined;
  try {
    clock(now);
    const canonical = canonicalConfig(config);
    const parts = cookieParts(value, STATE_PREFIX, 4);
    const iv = decode(parts[1], 12, 12);
    const ciphertext = decode(parts[2], MAX_PAYLOAD_BYTES);
    const tag = decode(parts[3], 16, 16);
    key = purposeKey(canonical, "oauth-state");
    const decipher = createDecipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
    decipher.setAAD(stateAdditionalData(canonical));
    decipher.setAuthTag(tag);
    plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const payload = parse(plaintext);
    if (!exactFields(payload, ["version", "origin", "issuer", "issuedAt", "expiresAt", "state", "nonce", "verifier", "returnTo"])
      || payload.version !== 1 || payload.origin !== canonical.origin || payload.issuer !== canonical.issuer
      || !lifetime(payload, now, STATE_LIFETIME_MS)) return null;
    return oauthState({ state: payload.state, nonce: payload.nonce, verifier: payload.verifier, returnTo: payload.returnTo }, canonical.origin);
  } catch { return null; }
  finally { key?.fill(0); plaintext?.fill(0); }
}
