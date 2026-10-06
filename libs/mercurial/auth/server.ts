import "server-only";

import { database } from "@lpst/mercurial-database";
import { headers } from "next/headers";
import { runAuthTransport, withAuthDeadline, type AuthDeadline } from "./deadline";
import { beginGoogleAuthorization, completeGoogleAuthorization, type GoogleFlowConfig } from "./google-flow";
import { GOOGLE_SESSION_PROOF_COOKIE, GOOGLE_STATE_COOKIE, issueGoogleSessionProof, verifyGoogleSessionProof, type GoogleSessionBinding } from "./google-proof";
import { keys } from "./keys";
import { createLocalAuth } from "./local";
import { googleIdentity } from "./policy";

const environment = keys();
const proofConfiguration = {
  secret: environment.BETTER_AUTH_SECRET,
  origin: new URL(environment.MERCURIAL_URL).origin,
  issuer: new URL("/api/auth", environment.MERCURIAL_URL).href,
};
const localConfiguration = {
  ...proofConfiguration,
  allowedDomain: environment.AUTH_ALLOWED_DOMAIN,
  clientId: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
};
const auth = createLocalAuth(database, localConfiguration);
export type Auth = typeof auth;
export type Session = NonNullable<Awaited<ReturnType<Auth["api"]["getSession"]>>>;
export type User = Session["user"];
const SESSION_COOKIE = `${new URL(proofConfiguration.origin).protocol === "https:" ? "__Secure-" : ""}better-auth.session_token`;

function cookieValue(requestHeaders: Headers, name: string): string | undefined {
  const matches = (requestHeaders.get("cookie") ?? "").split(";").map(row => row.trim()).filter(row => row.startsWith(`${name}=`));
  return matches.length === 1 ? matches[0].slice(name.length + 1) || undefined : undefined;
}
function serializeCookie(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}
function sessionBinding(current: Session, googleSubject: string, email: string): GoogleSessionBinding {
  return { userId: current.user.id, sessionId: current.session.id, sessionToken: current.session.token,
    googleSubject, email, expiresAt: new Date(current.session.expiresAt) };
}
function validSession(current: Session | null): current is Session {
  return !!current?.user && !!current.session && current.session.userId === current.user.id &&
    Number.isFinite(new Date(current.session.expiresAt).getTime()) && new Date(current.session.expiresAt).getTime() > Date.now();
}
/** Fresh database evidence only; legacy sessions need a new browser Google proof. */
export async function getSession(requestHeaders?: Headers, reportFailure?: (error: unknown) => void, deadline?: AuthDeadline): Promise<Session | null> {
  if (!deadline) return withAuthDeadline(undefined, scope => getSession(requestHeaders, reportFailure, scope));
  try {
    const incoming = requestHeaders ?? new Headers(await deadline.run(() => headers()));
    const proof = cookieValue(incoming, GOOGLE_SESSION_PROOF_COOKIE);
    if (!cookieValue(incoming, SESSION_COOKIE) || !proof) return null;
    const current = await runAuthTransport(deadline, () => auth.api.getSession({ headers: incoming,
      query: { disableCookieCache: true, disableRefresh: true } }));
    if (!validSession(current)) return null;
    const accounts = await runAuthTransport(deadline, () => database.account.findMany({ where: { userId: current.user.id } }));
    const identity = googleIdentity(current.user, accounts, environment.AUTH_ALLOWED_DOMAIN);
    if (!identity || !verifyGoogleSessionProof(proof, sessionBinding(current, identity.googleAccountId, identity.email), proofConfiguration)) return null;
    deadline.signal.throwIfAborted();
    return current;
  } catch (error) { reportFailure?.(error); return null; }
}

/** No body is needed for sign-out and no auth library catch-all is public. */
export async function localAuthHandler(request: Request, path: string[], deadline?: AuthDeadline): Promise<Response> {
  if (!deadline) return withAuthDeadline(request, scope => localAuthHandler(request, path, scope));
  if (path.join("/") !== "sign-out" || !isTrustedAuthMutation(request)) return Response.json({ error: "Accès refusé." }, { status: 403 });
  void request.body?.cancel().catch(() => {});
  return runAuthTransport(deadline, () => auth.api.signOut({ headers: request.headers, asResponse: true }));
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
      serializeCookie(name, "", 0),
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

/** Only the token verified by the bounded server Google flow reaches Better Auth. */
export async function establishGoogleSession(verified: Awaited<ReturnType<typeof completeGoogleAuthorization>>, deadline: AuthDeadline): Promise<{ session: Session; cookies: string[] }> {
  deadline.signal.throwIfAborted();
  const broker = createLocalAuth(database, localConfiguration, verified, deadline);
  const signedIn = await runAuthTransport(deadline, () => broker.api.signInSocial({
    body: { provider: "google", idToken: { token: verified.idToken, nonce: verified.nonce } },
    // Deliberately omit request headers/cookies. Existing sessions cannot affect this login.
    returnHeaders: true,
  }));
  deadline.signal.throwIfAborted();
  const data = signedIn.response;
  const sessionCookies = signedIn.headers.getSetCookie().filter(cookie => cookie.startsWith(`${SESSION_COOKIE}=`));
  if (!data || data.redirect !== false || !("token" in data) || !("user" in data) || !data.token || !data.user || sessionCookies.length !== 1) {
    throw new Error("Google sign-in did not establish a local session.");
  }
  const privateHeaders = new Headers({ cookie: sessionCookies.map(cookie => cookie.split(";", 1)[0]).join("; ") });
  const current = await runAuthTransport(deadline, () => auth.api.getSession({ headers: privateHeaders,
    query: { disableCookieCache: true, disableRefresh: true } }));
  if (!validSession(current) || current.user.id !== data.user.id || current.session.token !== data.token) throw new Error("Google session evidence did not match.");
  const accounts = await runAuthTransport(deadline, () => database.account.findMany({ where: { userId: current.user.id } }));
  const identity = googleIdentity(current.user, accounts, environment.AUTH_ALLOWED_DOMAIN);
  if (!identity || identity.googleAccountId !== verified.google.subject || identity.email !== verified.google.email) throw new Error("Google identity evidence did not match.");
  deadline.signal.throwIfAborted();
  const proof = issueGoogleSessionProof(sessionBinding(current, identity.googleAccountId, identity.email), proofConfiguration);
  const maxAge = Math.min(7 * 24 * 60 * 60, Math.floor((new Date(current.session.expiresAt).getTime() - Date.now()) / 1000));
  return { session: current, cookies: [...sessionCookies, serializeCookie(GOOGLE_SESSION_PROOF_COOKIE, proof, maxAge)] };
}

/** Google authentication and local sessions are owned by Mercurial. */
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
      serializeCookie(GOOGLE_STATE_COOKIE, "", 0),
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
