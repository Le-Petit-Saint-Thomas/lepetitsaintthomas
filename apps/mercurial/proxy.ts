import { getSession, managedAuthMiddleware, withAuthDeadline } from "@lpst/mercurial-auth/server";
import { NextResponse, type NextRequest } from "next/server";
import { logEvent, requestId, withRequestLogContext } from "./lib/server-log";

function retainSessionCookies(source: Response | undefined, target: NextResponse): NextResponse {
  for (const cookie of source?.headers.getSetCookie() ?? []) target.headers.append("Set-Cookie", cookie);
  return target;
}

export async function proxy(request: NextRequest) {
  return withRequestLogContext(() => withAuthDeadline(request, async (deadline) => {
    const started = performance.now();
    let managedResponse: Response | undefined;
    try {
      const response = await managedAuthMiddleware(request, deadline);
      managedResponse = response;
      const destination = response.headers.get("location");
      if (destination && request.nextUrl.searchParams.has("neon_auth_session_verifier")) {
        const target = new URL(destination, request.url);
        if (target.origin === request.nextUrl.origin && target.pathname === request.nextUrl.pathname &&
          !target.searchParams.has("neon_auth_session_verifier")) {
          // The SDK exchanges the challenge before the next request can run
          // local membership policy. Return its redirect and HTTP-only cookies.
          response.headers.set("X-Request-Id", requestId()!);
          response.headers.set("Cache-Control", "no-store");
          logEvent("http.request", { outcome: "success", route: "auth.guard", stage: "request", status: response.status, durationMs: performance.now() - started });
          return response;
        }
      }
    } catch (error) {
      logEvent("authorization.denied", { outcome: "failed", route: "auth.guard", stage: "authorization", error });
    }
    const session = await getSession(request.headers, (error) => {
      logEvent("authorization.denied", { outcome: "failed", route: "auth.guard", stage: "authorization", error });
    }, deadline);
    // The route owns correlation for authorized requests. A middleware response
    // header here could overwrite its X-Request-Id and break support references.
    if (session) return retainSessionCookies(managedResponse, NextResponse.next());

    let response: NextResponse;
    if (request.nextUrl.pathname.startsWith("/api/")) {
      response = NextResponse.json({ error: "Authentification requise.", requestId: requestId() }, { status: 401 });
    } else {
      const signInURL = new URL("/sign-in", request.url);
      const callback = request.nextUrl.clone();
      callback.searchParams.delete("neon_auth_session_verifier");
      signInURL.searchParams.set("callbackURL", `${callback.pathname}${callback.search}`);
      response = NextResponse.redirect(signInURL);
    }
    logEvent("authorization.denied", { outcome: "denied", route: "auth.guard", stage: "authorization", reason: "unauthenticated", status: response.status, durationMs: performance.now() - started });
    logEvent("http.request", { outcome: "denied", route: "auth.guard", stage: "request", status: response.status, durationMs: performance.now() - started });
    response.headers.set("X-Request-Id", requestId()!);
    response.headers.set("Cache-Control", "no-store");
    return retainSessionCookies(managedResponse, response);
  }));
}

export const config = {
  matcher: [
    "/((?!sign-in|api/auth|api/mailboxes/google/callback|api/cron/mailboxes|_next/static|_next/image|favicon.ico|.*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ico|woff2?|map|txt)).*)",
  ],
};
