import "server-only";

import { database } from "@lpst/mercurial-database";
import { createNeonAuth } from "@neondatabase/auth/next/server";
import {
  createAuthServer,
  extractNeonAuthCookies,
  NEON_AUTH_SESSION_COOKIE_NAME,
  NEON_AUTH_SESSION_DATA_COOKIE_NAME,
  parseCookieValue,
  parseSessionData,
  resolveNeonAuthLogging,
  serializeSetCookie,
  type CookieOptions,
} from "@neondatabase/auth/server";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import {
  runAuthTransport,
  withAuthDeadline,
  type AuthDeadline,
} from "./deadline";
import { resolveLocalUser, type LocalUser } from "./identity";
import {
  beginGoogleAuthorization,
  completeGoogleAuthorization,
  type GoogleFlowConfig,
} from "./google-flow";
import {
  GOOGLE_SESSION_PROOF_COOKIE,
  GOOGLE_STATE_COOKIE,
  issueGoogleSessionProof,
  verifyGoogleSessionProof,
  type GoogleSessionBinding,
} from "./google-proof";
import { keys } from "./keys";
import { managedGoogleIdentity } from "./policy";

const environment = keys();
const logging = resolveNeonAuthLogging({ logLevel: "silent" });
const proofConfiguration = {
  secret: environment.NEON_AUTH_COOKIE_SECRET,
  origin: new URL(environment.MERCURIAL_URL).origin,
  issuer: environment.NEON_AUTH_BASE_URL,
};

const auth = createNeonAuth({
  baseUrl: environment.NEON_AUTH_BASE_URL,
  cookies: { secret: environment.NEON_AUTH_COOKIE_SECRET, sameSite: "lax" },
  // The SDK's default metadata includes raw errors. Correlation and bounded
  // diagnostics are provided by getSession's caller and the route wrapper.
  logLevel: "silent",
});

export type Auth = typeof auth;
type ManagedSession = NonNullable<
  Awaited<ReturnType<Auth["getSession"]>>["data"]
>;
export type Session = {
  session: NonNullable<ManagedSession["session"]>;
  user: LocalUser;
};
export type User = LocalUser;

const middleware = auth.middleware({ loginUrl: "/sign-in" });
const handlers = auth.handler();

/** Keep framework types inside this package across pnpm peer snapshots. */
export async function managedAuthMiddleware(
  request: Request,
  deadline?: AuthDeadline,
): Promise<Response> {
  if (!deadline)
    return withAuthDeadline(request, (scope) =>
      managedAuthMiddleware(request, scope),
    );
  const incoming = new Headers(request.headers);
  for (const name of ["content-type", "content-length", "transfer-encoding"])
    incoming.delete(name);
  // Middleware reads identity only. The app retains its original mutation body.
  // 0.5.0-beta does not forward this signal to its main upstream fetch. The
  // local deadline still bounds the response; the SDK's cache-mint fetch has
  // its own supported three-second abort. Keep the signal for SDK updates.
  return runAuthTransport(deadline, (signal) =>
    middleware(
      new NextRequest(request.url, {
        method: "GET",
        headers: incoming,
        signal,
      }),
    ),
  );
}

/** Bound the official handler's sign-in, sign-out and OAuth exchange work. */
export async function managedAuthHandler(
  request: Request,
  path: string[],
  deadline?: AuthDeadline,
): Promise<Response> {
  if (!deadline)
    return withAuthDeadline(request, (scope) =>
      managedAuthHandler(request, path, scope),
    );
  const method = request.method === "GET" ? handlers.GET : handlers.POST;
  let authRequest = request;
  if (request.method === "POST" && path.join("/") === "sign-out") {
    // Sign-out has no user payload. The pinned SDK otherwise buffers an
    // unbounded request.text() which its unsupported fetch signal cannot cancel.
    void request.body?.cancel().catch(() => {});
    const incoming = new Headers(request.headers);
    for (const name of ["content-type", "content-length", "transfer-encoding"])
      incoming.delete(name);
    const url = new URL(request.url);
    url.search = "";
    url.hash = "";
    authRequest = new Request(url, {
      method: "POST",
      headers: incoming,
      signal: request.signal,
    });
  }
  return runAuthTransport(deadline, async (signal) => {
    const response = await method(new NextRequest(authRequest, { signal }), {
      params: Promise.resolve({ path }),
    });
    return bufferAuthResponse(response, signal);
  });
}

/** The SDK returns an upstream stream; headers alone must not end its budget. */
async function bufferAuthResponse(
  response: Response,
  signal: AbortSignal,
): Promise<Response> {
  if (!response.body) {
    signal.throwIfAborted();
    return response;
  }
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
      if (size > 64 * 1024) {
        cancel();
        throw Object.assign(
          new RangeError("Managed authentication response is too large."),
          { status: 503 },
        );
      }
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: response.headers,
    });
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export function hasManagedSessionCookie(requestHeaders: Headers): boolean {
  return Boolean(
    parseCookieValue(
      requestHeaders.get("cookie") ?? "",
      NEON_AUTH_SESSION_COOKIE_NAME,
    ),
  );
}

/** Header-bound SDK reader also works in Next's proxy before its RSC context. */
function requestAuth(requestHeaders: Headers) {
  return createAuthServer({
    baseUrl: environment.NEON_AUTH_BASE_URL,
    cookieSecret: environment.NEON_AUTH_COOKIE_SECRET,
    sameSite: "lax",
    log: logging,
    context: () => ({
      // Policy must use current server evidence, not the SDK's five-minute
      // cached profile. The SDK still validates the primary managed session.
      getCookies: () =>
        extractNeonAuthCookies(requestHeaders)
          .split("; ")
          .filter(
            (cookie) =>
              !cookie.startsWith(`${NEON_AUTH_SESSION_DATA_COOKIE_NAME}=`),
          )
          .join("; "),
      // Session refresh cookies are carried by auth.middleware()/handler().
      setCookie: () => {},
      getHeader: (name) => requestHeaders.get(name),
      getOrigin: () =>
        requestHeaders.get("origin") ||
        requestHeaders.get("referer")?.split("/").slice(0, 3).join("/") ||
        "",
      getFramework: () => "nextjs",
    }),
  });
}

export async function getSession(
  requestHeaders?: Headers,
  reportFailure?: (error: unknown) => void,
  deadline?: AuthDeadline,
): Promise<Session | null> {
  if (!deadline)
    return withAuthDeadline(undefined, (scope) =>
      getSession(requestHeaders, reportFailure, scope),
    );
  try {
    const incoming =
      requestHeaders ?? new Headers(await deadline.run(() => headers()));
    // Anonymous checks and offline deployment qualification never contact Neon.
    if (!hasManagedSessionCookie(incoming)) return null;
    const proof = parseCookieValue(
      incoming.get("cookie") ?? "",
      GOOGLE_SESSION_PROOF_COOKIE,
    );
    // Direct managed OTP/social sessions are not Mercurial Google sign-ins.
    if (!proof) return null;
    const reader = requestAuth(incoming);
    const result = await runAuthTransport(deadline, (signal) =>
      reader.getSession({
        query: { disableCookieCache: "true" },
        fetchOptions: { signal },
      }),
    );
    if (result.error) throw result.error;
    const managed = parseSessionData(result.data, logging);
    if (
      !managed?.user ||
      !managed.session ||
      managed.session.userId !== managed.user.id ||
      !Number.isFinite(new Date(managed.session.expiresAt).getTime()) ||
      new Date(managed.session.expiresAt).getTime() <= Date.now()
    )
      return null;
    const providers = await runAuthTransport(deadline, (signal) =>
      reader.listAccounts({ fetchOptions: { signal } }),
    );
    if (providers.error) throw providers.error;
    const identity = managedGoogleIdentity(
      managed.user,
      providers.data,
      environment.AUTH_ALLOWED_DOMAIN,
    );
    if (
      !identity ||
      !verifyGoogleSessionProof(
        proof,
        sessionBinding(managed, identity.googleAccountId, identity.email),
        proofConfiguration,
      )
    )
      return null;
    const localUser = await deadline.run((signal) =>
      resolveLocalUser(
        {
          issuer: environment.NEON_AUTH_BASE_URL,
          user: managed.user,
          accounts: providers.data,
          allowedDomain: environment.AUTH_ALLOWED_DOMAIN,
        },
        database,
        { signal },
      ),
    );
    if (!localUser) return null;
    return {
      user: localUser,
      session: { ...managed.session, userId: localUser.id },
    };
  } catch (error) {
    reportFailure?.(error);
    return null;
  }
}

function sessionBinding(
  managed: ManagedSession,
  googleSubject: string,
  email: string,
): GoogleSessionBinding {
  if (!managed.session || !managed.user)
    throw new Error("Managed Google session is unavailable.");
  return {
    userId: managed.user.id,
    sessionId: managed.session.id,
    sessionToken: managed.session.token,
    googleSubject,
    email,
    expiresAt: new Date(managed.session.expiresAt),
  };
}

function googleConfiguration(): GoogleFlowConfig {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret)
    throw Object.assign(new Error("Google sign-in is unavailable."), {
      status: 503,
    });
  return {
    ...proofConfiguration,
    clientId,
    clientSecret,
    allowedDomain: environment.AUTH_ALLOWED_DOMAIN,
  };
}

export function clearGoogleCookies(response: Response): Response {
  for (const name of [GOOGLE_SESSION_PROOF_COOKIE, GOOGLE_STATE_COOKIE]) {
    response.headers.append(
      "Set-Cookie",
      serializeSetCookie({
        name,
        value: "",
        secure: true,
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      }),
    );
  }
  return response;
}

export function isTrustedAuthMutation(request: Request): boolean {
  return (
    request.method === "POST" &&
    request.headers.get("origin") === proofConfiguration.origin &&
    request.headers.get("sec-fetch-site") !== "cross-site"
  );
}

/** Only a locally verified, nonce-bound Google token may enter this server-only operation. */
export async function establishGoogleSession(
  verified: Awaited<ReturnType<typeof completeGoogleAuthorization>>,
  deadline: AuthDeadline,
): Promise<{ session: Session; cookies: string[] }> {
  const privateCookies = new Map<
    string,
    { value: string; options: CookieOptions }
  >();
  const reader = createAuthServer({
    baseUrl: environment.NEON_AUTH_BASE_URL,
    cookieSecret: environment.NEON_AUTH_COOKIE_SECRET,
    sameSite: "lax",
    log: logging,
    context: () => ({
      // A pre-existing OTP or managed session can never influence this sign-in.
      getCookies: () =>
        [...privateCookies]
          .filter(([name]) => name !== NEON_AUTH_SESSION_DATA_COOKIE_NAME)
          .map(([name, cookie]) => `${name}=${cookie.value}`)
          .join("; "),
      setCookie: (name, value, options) => {
        if (
          !deadline.signal.aborted &&
          (name === NEON_AUTH_SESSION_COOKIE_NAME ||
            name === NEON_AUTH_SESSION_DATA_COOKIE_NAME)
        ) {
          privateCookies.set(name, { value, options });
        }
      },
      getHeader: () => null,
      getOrigin: () => proofConfiguration.origin,
      getFramework: () => "nextjs",
    }),
  });
  const signedIn = await runAuthTransport(deadline, (signal) =>
    reader.signIn.social({
      provider: "google",
      idToken: { token: verified.idToken, nonce: verified.nonce },
      fetchOptions: { signal },
    }),
  );
  if (signedIn.error) throw signedIn.error;
  const signedInData = signedIn.data;
  if (
    !signedInData ||
    signedInData.redirect !== false ||
    !("token" in signedInData) ||
    !("user" in signedInData) ||
    typeof signedInData.token !== "string" ||
    !signedInData.token ||
    !signedInData.user ||
    !privateCookies.get(NEON_AUTH_SESSION_COOKIE_NAME)?.value
  ) {
    throw new Error("Managed Google sign-in did not establish a session.");
  }
  const result = await runAuthTransport(deadline, (signal) =>
    reader.getSession({
      query: { disableCookieCache: "true" },
      fetchOptions: { signal },
    }),
  );
  if (result.error) throw result.error;
  const managed = parseSessionData(result.data, logging);
  if (
    !managed.user ||
    !managed.session ||
    managed.session.userId !== managed.user.id ||
    managed.user.id !== signedInData.user.id ||
    managed.session.token !== signedInData.token ||
    !Number.isFinite(new Date(managed.session.expiresAt).getTime()) ||
    new Date(managed.session.expiresAt).getTime() <= Date.now()
  ) {
    throw new Error("Managed Google session evidence did not match.");
  }
  const accounts = await runAuthTransport(deadline, (signal) =>
    reader.listAccounts({ fetchOptions: { signal } }),
  );
  if (accounts.error) throw accounts.error;
  const identity = managedGoogleIdentity(
    managed.user,
    accounts.data,
    environment.AUTH_ALLOWED_DOMAIN,
  );
  if (
    !identity ||
    identity.googleAccountId !== verified.google.subject ||
    identity.email !== verified.google.email
  ) {
    throw new Error("Managed Google identity evidence did not match.");
  }
  const user = await deadline.run((signal) =>
    resolveLocalUser(
      {
        issuer: environment.NEON_AUTH_BASE_URL,
        user: managed.user,
        accounts: accounts.data,
        allowedDomain: environment.AUTH_ALLOWED_DOMAIN,
      },
      database,
      { signal },
    ),
  );
  if (!user)
    throw Object.assign(new Error("Google identity is not authorized."), {
      status: 403,
    });
  deadline.signal.throwIfAborted();
  const proof = issueGoogleSessionProof(
    sessionBinding(managed, identity.googleAccountId, identity.email),
    proofConfiguration,
  );
  const maxAge = Math.min(
    7 * 24 * 60 * 60,
    Math.floor(
      (new Date(managed.session.expiresAt).getTime() - Date.now()) / 1000,
    ),
  );
  return {
    session: { user, session: { ...managed.session, userId: user.id } },
    cookies: [
      ...[...privateCookies].map(([name, cookie]) =>
        serializeSetCookie({ name, value: cookie.value, ...cookie.options }),
      ),
      serializeSetCookie({
        name: GOOGLE_SESSION_PROOF_COOKIE,
        value: proof,
        secure: true,
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge,
      }),
    ],
  };
}

/** The app proves Google authentication; Neon remains the sole session authority. */
export async function googleAuthHandler(
  request: Request,
  callbackURL?: unknown,
  reportFailure?: (error: unknown) => void,
  deadline?: AuthDeadline,
): Promise<Response> {
  if (!deadline)
    return withAuthDeadline(request, (scope) =>
      googleAuthHandler(request, callbackURL, reportFailure, scope),
    );
  deadline.signal.throwIfAborted();
  if (request.method === "POST") {
    if (!isTrustedAuthMutation(request)) {
      return Response.json({ error: "Accès refusé." }, { status: 403 });
    }
    return beginGoogleAuthorization(callbackURL, googleConfiguration());
  }
  try {
    const verified = await completeGoogleAuthorization(
      request,
      googleConfiguration(),
      deadline,
    );
    const established = await establishGoogleSession(verified, deadline);
    const response = new Response(null, {
      status: 303,
      headers: {
        Location: new URL(verified.returnTo, proofConfiguration.origin).href,
      },
    });
    for (const cookie of established.cookies)
      response.headers.append("Set-Cookie", cookie);
    response.headers.append(
      "Set-Cookie",
      serializeSetCookie({
        name: GOOGLE_STATE_COOKIE,
        value: "",
        secure: true,
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 0,
      }),
    );
    return response;
  } catch (error) {
    reportFailure?.(error);
    if (
      error &&
      typeof error === "object" &&
      "status" in error &&
      error.status === 503
    ) {
      return clearGoogleCookies(
        Response.json(
          { error: "La connexion Google est temporairement indisponible." },
          { status: 503 },
        ),
      );
    }
    return clearGoogleCookies(
      new Response(null, {
        status: 303,
        headers: {
          Location: new URL(
            "/sign-in?error=google_sign_in_failed",
            proofConfiguration.origin,
          ).href,
        },
      }),
    );
  }
}

export {
  isAllowedEmail,
  isAuthorizedStoredUser,
  validateGoogleUser,
} from "./policy";
export { withAuthDeadline, type AuthDeadline } from "./deadline";
