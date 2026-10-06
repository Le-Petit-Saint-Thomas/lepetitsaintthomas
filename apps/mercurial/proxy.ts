import { getSession, withAuthDeadline } from "@lpst/mercurial-auth/server";
import { NextResponse, type NextRequest } from "next/server";
import { logEvent, requestId, withRequestLogContext } from "./lib/server-log";

export async function proxy(request: NextRequest) {
  return withRequestLogContext(() => withAuthDeadline(request, async (deadline) => {
    const started = performance.now();
    const session = await getSession(request.headers, (error) => {
      logEvent("authorization.denied", { outcome: "failed", route: "auth.guard", stage: "authorization", error });
    }, deadline);
    // The route owns correlation for authorized requests. A middleware response
    // header here could overwrite its X-Request-Id and break support references.
    if (session) return NextResponse.next();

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
    return response;
  }));
}

export const config = {
  matcher: [
    "/((?!sign-in|api/auth|api/mailboxes/google/callback|api/cron/mailboxes|_next/static|_next/image|favicon.ico|.*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ico|woff2?|map|txt)).*)",
  ],
};
