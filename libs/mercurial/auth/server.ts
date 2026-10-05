import "server-only";

import { database } from "@lpst/mercurial-database";
import { createNeonAuth } from "@neondatabase/auth/next/server";
import { createAuthServer, extractNeonAuthCookies, NEON_AUTH_SESSION_COOKIE_NAME,
  NEON_AUTH_SESSION_DATA_COOKIE_NAME, parseCookieValue, parseSessionData, resolveNeonAuthLogging } from "@neondatabase/auth/server";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { runAuthTransport, withAuthDeadline, type AuthDeadline } from "./deadline";
import { resolveLocalUser, type LocalUser } from "./identity";
import { keys } from "./keys";

const environment = keys();
const logging = resolveNeonAuthLogging({ logLevel: "silent" });

export const auth = createNeonAuth({
  baseUrl: environment.NEON_AUTH_BASE_URL,
  cookies: { secret: environment.NEON_AUTH_COOKIE_SECRET, sameSite: "lax" },
  // The SDK's default metadata includes raw errors. Correlation and bounded
  // diagnostics are provided by getSession's caller and the route wrapper.
  logLevel: "silent",
});

export type Auth = typeof auth;
type ManagedSession = NonNullable<Awaited<ReturnType<Auth["getSession"]>>["data"]>;
export type Session = { session: NonNullable<ManagedSession["session"]>; user: LocalUser };
export type User = LocalUser;

const middleware = auth.middleware({ loginUrl: "/sign-in" });
const handlers = auth.handler();

/** Keep framework types inside this package across pnpm peer snapshots. */
export async function managedAuthMiddleware(request: Request, deadline?: AuthDeadline): Promise<Response> {
  if (!deadline) return withAuthDeadline(request, (scope) => managedAuthMiddleware(request, scope));
  const incoming = new Headers(request.headers);
  for (const name of ["content-type", "content-length", "transfer-encoding"]) incoming.delete(name);
  // Middleware reads identity only. The app retains its original mutation body.
  // 0.5.0-beta does not forward this signal to its main upstream fetch. The
  // local deadline still bounds the response; the SDK's cache-mint fetch has
  // its own supported three-second abort. Keep the signal for SDK updates.
  return runAuthTransport(deadline, (signal) => middleware(new NextRequest(request.url, { method: "GET", headers: incoming, signal })));
}

/** Bound the official handler's sign-in, sign-out and OAuth exchange work. */
export async function managedAuthHandler(request: Request, path: string[], deadline?: AuthDeadline): Promise<Response> {
  if (!deadline) return withAuthDeadline(request, (scope) => managedAuthHandler(request, path, scope));
  const method = request.method === "GET" ? handlers.GET : handlers.POST;
  return runAuthTransport(deadline, async (signal) => {
    const response = await method(new NextRequest(request, { signal }), { params: Promise.resolve({ path }) });
    return bufferAuthResponse(response, signal);
  });
}

/** The SDK returns an upstream stream; headers alone must not end its budget. */
async function bufferAuthResponse(response: Response, signal: AbortSignal): Promise<Response> {
  if (!response.body) { signal.throwIfAborted(); return response; }
  const reader = response.body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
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
        throw Object.assign(new RangeError("Managed authentication response is too large."), { status: 503 });
      }
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export function hasManagedSessionCookie(requestHeaders: Headers): boolean {
  return Boolean(parseCookieValue(requestHeaders.get("cookie") ?? "", NEON_AUTH_SESSION_COOKIE_NAME));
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
      getCookies: () => extractNeonAuthCookies(requestHeaders).split("; ")
        .filter((cookie) => !cookie.startsWith(`${NEON_AUTH_SESSION_DATA_COOKIE_NAME}=`)).join("; "),
      // Session refresh cookies are carried by auth.middleware()/handler().
      setCookie: () => {},
      getHeader: (name) => requestHeaders.get(name),
      getOrigin: () => requestHeaders.get("origin") || requestHeaders.get("referer")?.split("/").slice(0, 3).join("/") || "",
      getFramework: () => "nextjs",
    }),
  });
}

export async function getSession(requestHeaders?: Headers, reportFailure?: (error: unknown) => void, deadline?: AuthDeadline): Promise<Session | null> {
  if (!deadline) return withAuthDeadline(undefined, (scope) => getSession(requestHeaders, reportFailure, scope));
  try {
    const incoming = requestHeaders ?? new Headers(await deadline.run(() => headers()));
    // Anonymous checks and offline deployment qualification never contact Neon.
    if (!hasManagedSessionCookie(incoming)) return null;
    const reader = requestAuth(incoming);
    const result = await runAuthTransport(deadline, (signal) => reader.getSession({ fetchOptions: { signal } }));
    if (result.error) throw result.error;
    const managed = parseSessionData(result.data, logging);
    if (!managed?.user || !managed.session || managed.session.userId !== managed.user.id ||
      !Number.isFinite(new Date(managed.session.expiresAt).getTime()) || new Date(managed.session.expiresAt).getTime() <= Date.now()) return null;
    const providers = await runAuthTransport(deadline, (signal) => reader.listAccounts({ fetchOptions: { signal } }));
    if (providers.error) throw providers.error;
    const localUser = await deadline.run((signal) => resolveLocalUser({ issuer: environment.NEON_AUTH_BASE_URL,
      user: managed.user, accounts: providers.data, allowedDomain: environment.AUTH_ALLOWED_DOMAIN }, database, { signal }));
    if (!localUser) return null;
    return { user: localUser, session: { ...managed.session, userId: localUser.id } };
  } catch (error) {
    reportFailure?.(error);
    return null;
  }
}

export { isAllowedEmail, isAuthorizedStoredUser, validateGoogleUser } from "./policy";
export { withAuthDeadline, type AuthDeadline } from "./deadline";
