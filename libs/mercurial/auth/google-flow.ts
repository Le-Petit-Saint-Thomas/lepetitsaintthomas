import "server-only";

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import {
  AUTH_DEADLINE_MS,
  runAuthTransport,
  type AuthDeadline,
} from "./deadline";
import {
  GOOGLE_STATE_COOKIE,
  openGoogleOAuthState,
  sealGoogleOAuthState,
} from "./google-proof";
import { isAllowedEmail } from "./policy";

export type GoogleFlowConfig = {
  secret: string;
  origin: string;
  issuer: string;
  clientId: string;
  clientSecret: string;
  allowedDomain: string;
};

class GoogleFlowError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number) {
    super("Google authentication could not be verified.");
    this.status = status;
    this.code =
      status >= 500 ? "GOOGLE_AUTH_UNAVAILABLE" : "GOOGLE_AUTH_INVALID";
  }
}
const failure = (status: number) => new GoogleFlowError(status);
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_CERTS_ENDPOINT = "https://www.googleapis.com/oauth2/v3/certs";
const MAX_RESPONSE_BYTES = 64 * 1024;

function canonicalOrigin(config: GoogleFlowConfig): string {
  const url = new URL(config.origin);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && local)) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw failure(400);
  return url.origin;
}

function returnPath(value: unknown, origin: string): string {
  if (value === undefined) return "/";
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 2048 ||
    value.trim() !== value ||
    /[\u0000-\u001f\u007f\\]/u.test(value) ||
    (!value.startsWith("/") && !/^https:\/\//iu.test(value))
  )
    throw failure(400);
  const url = new URL(value, origin);
  const path = url.pathname + url.search + url.hash;
  if (
    url.origin !== origin ||
    url.username ||
    url.password ||
    path.startsWith("//") ||
    Buffer.byteLength(path, "utf8") > 2048
  )
    throw failure(400);
  return path;
}

/** Google supplies identity; Neon remains the owner of the eventual session. */
export function beginGoogleAuthorization(
  callbackURL: unknown,
  config: GoogleFlowConfig,
): Response {
  try {
    const origin = canonicalOrigin(config);
    const state = {
      state: randomBytes(32).toString("base64url"),
      nonce: randomBytes(32).toString("base64url"),
      verifier: randomBytes(32).toString("base64url"),
      returnTo: returnPath(callbackURL, origin),
    };
    const sealed = sealGoogleOAuthState(state, config);
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: `${origin}/api/auth/callback/google`,
      response_type: "code",
      scope: "openid email profile",
      state: state.state,
      nonce: state.nonce,
      code_challenge: createHash("sha256")
        .update(state.verifier)
        .digest("base64url"),
      code_challenge_method: "S256",
      prompt: "select_account",
    }).toString();
    return Response.json(
      { url: url.href, redirect: true },
      {
        headers: {
          "Cache-Control": "no-store",
          "Set-Cookie": `${GOOGLE_STATE_COOKIE}=${sealed}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
        },
      },
    );
  } catch {
    throw failure(400);
  }
}

function equal(value: string, expected: string): boolean {
  const left = Buffer.from(value, "utf8");
  const right = Buffer.from(expected, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

function stateCookie(request: Request): string | undefined {
  const raw = request.headers.get("cookie") ?? "";
  if (raw.length > 8192) throw failure(400);
  const matching = raw
    .split(";")
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${GOOGLE_STATE_COOKIE}=`));
  if (matching.length !== 1) throw failure(400);
  return matching[0].slice(GOOGLE_STATE_COOKIE.length + 1);
}

async function boundedBody(
  response: Response,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer>> {
  if (!response.body) throw failure(503);
  const reader = response.body.getReader();
  const cancel = () => {
    void reader.cancel().catch(() => {});
  };
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    signal.throwIfAborted();
    while (true) {
      const { done, value } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_RESPONSE_BYTES) {
        cancel();
        throw failure(503);
      }
      chunks.push(value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      result.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return result;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

async function googleRequest(
  url: string,
  init: RequestInit,
  deadline: AuthDeadline,
): Promise<Response> {
  try {
    return await runAuthTransport(deadline, async (signal) => {
      const combined = init.signal
        ? AbortSignal.any([signal, init.signal])
        : signal;
      let response: Response;
      try {
        response = await fetch(url, {
          ...init,
          signal: combined,
          redirect: "error",
          credentials: "omit",
          cache: "no-store",
        });
      } catch {
        combined.throwIfAborted();
        throw failure(503);
      }
      if (response.status !== 200) {
        void response.body?.cancel().catch(() => {});
        throw failure(response.status >= 500 ? 503 : 401);
      }
      const bytes = await boundedBody(response, combined);
      return new Response(bytes, {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
  } catch (error) {
    deadline.signal.throwIfAborted();
    if (error instanceof GoogleFlowError) throw error;
    throw failure(503);
  }
}

/** Return server-only evidence; the caller owns state clearing and Neon cookie writes. */
export async function completeGoogleAuthorization(
  request: Request,
  config: GoogleFlowConfig,
  deadline: AuthDeadline,
): Promise<{
  idToken: string;
  nonce: string;
  google: { subject: string; email: string };
  returnTo: string;
}> {
  try {
    deadline.signal.throwIfAborted();
    const origin = canonicalOrigin(config);
    const url = new URL(request.url);
    // Next standalone may construct Request.url from its internal listener.
    // Caddy preserves the public Host; forwarding headers never choose origins.
    const host = request.headers.get("host");
    const matchesOrigin =
      host === null ? url.origin === origin : host === new URL(origin).host;
    if (
      request.method !== "GET" ||
      !matchesOrigin ||
      url.pathname !== "/api/auth/callback/google" ||
      url.search.length > 8192
    )
      throw failure(400);
    const names = [...url.searchParams.keys()];
    if (
      new Set(names).size !== names.length ||
      [
        "error",
        "error_description",
        "error_uri",
        "id_token",
        "access_token",
        "token",
      ].some((name) => url.searchParams.has(name))
    )
      throw failure(400);
    const code = url.searchParams.get("code");
    const returnedState = url.searchParams.get("state");
    if (
      !code ||
      !/^[\x21-\x7e]{1,4096}$/u.test(code) ||
      !returnedState ||
      !/^[A-Za-z0-9_-]{43}$/u.test(returnedState)
    )
      throw failure(400);
    const state = openGoogleOAuthState(stateCookie(request), config);
    if (!state || !equal(returnedState, state.state)) throw failure(400);

    const exchange = await googleRequest(
      GOOGLE_TOKEN_ENDPOINT,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          code,
          client_id: config.clientId,
          client_secret: config.clientSecret,
          redirect_uri: `${origin}/api/auth/callback/google`,
          grant_type: "authorization_code",
          code_verifier: state.verifier,
        }),
      },
      deadline,
    );
    let body: unknown;
    try {
      body = await deadline.run(() => exchange.json());
    } catch {
      deadline.signal.throwIfAborted();
      throw failure(503);
    }
    const idToken =
      body && typeof body === "object" && !Array.isArray(body)
        ? (body as Record<string, unknown>).id_token
        : undefined;
    if (typeof idToken !== "string" || !idToken || idToken.length > 16_384)
      throw failure(401);

    // A resolver belongs to this callback so its fetch cannot inherit another
    // request's deadline. JOSE resolves keys only from this fixed Google URL.
    const googleKeys = createRemoteJWKSet(new URL(GOOGLE_CERTS_ENDPOINT), {
      timeoutDuration: AUTH_DEADLINE_MS,
      [customFetch]: async (resource, options) => {
        if (resource !== GOOGLE_CERTS_ENDPOINT) throw failure(503);
        return googleRequest(resource, options, deadline);
      },
    });
    const { payload } = await deadline.run(() =>
      jwtVerify(idToken, googleKeys, {
        algorithms: ["RS256"],
        issuer: ["https://accounts.google.com", "accounts.google.com"],
        audience: config.clientId,
        maxTokenAge: 600,
        requiredClaims: [
          "exp",
          "iat",
          "sub",
          "email",
          "email_verified",
          "nonce",
        ],
      }),
    );
    if (
      typeof payload.sub !== "string" ||
      !/^[\x21-\x7e]{1,255}$/u.test(payload.sub) ||
      typeof payload.nonce !== "string" ||
      !equal(payload.nonce, state.nonce) ||
      payload.email_verified !== true ||
      typeof payload.email !== "string" ||
      !isAllowedEmail(payload.email, config.allowedDomain) ||
      (payload.azp !== undefined && payload.azp !== config.clientId) ||
      (Array.isArray(payload.aud) &&
        payload.aud.length > 1 &&
        payload.azp !== config.clientId)
    )
      throw failure(401);
    deadline.signal.throwIfAborted();
    return {
      idToken,
      nonce: state.nonce,
      google: {
        subject: payload.sub,
        email: payload.email.trim().toLocaleLowerCase("en-US"),
      },
      returnTo: state.returnTo,
    };
  } catch (error) {
    deadline.signal.throwIfAborted();
    if (error instanceof GoogleFlowError) throw error;
    // JOSE/provider errors can retain payloads. Never pass those objects to logs.
    throw failure(401);
  }
}
