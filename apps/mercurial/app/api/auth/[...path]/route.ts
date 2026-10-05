import { logEvent, withRouteLog } from "@/lib/server-log";
import { getSession, managedAuthHandler } from "@lpst/mercurial-auth/server";
import type { NextRequest } from "next/server";

type Context = { params: Promise<{ path: string[] }> };

function denied() {
  return Response.json({ error: "Accès refusé." }, { status: 403 });
}

function sameOriginCallback(value: unknown, requestURL: string): boolean {
  if (value === undefined) return true;
  if (typeof value !== "string" || !value.trim() || /[\\\u0000-\u0020]/.test(value)) return false;
  try { return new URL(value, requestURL).origin === new URL(requestURL).origin; }
  catch { return false; }
}

export const GET = withRouteLog("auth", async (request: NextRequest, context: Context) => {
  const path = (await context.params).path.join("/");
  if (path === "ok") return Response.json({ ok: true });
  if (path === "get-session") {
    const session = await getSession(request.headers, (error) => {
      logEvent("authorization.denied", { outcome: "failed", route: "auth", stage: "authorization", error });
    });
    return Response.json(session);
  }
  if (path === "callback/google") return managedAuthHandler(request, path.split("/"));
  return denied();
});

export const POST = withRouteLog("auth", async (request: NextRequest, context: Context) => {
  const path = (await context.params).path.join("/");
  if (path === "sign-out") return managedAuthHandler(request, path.split("/"));
  if (path !== "sign-in/social") return denied();
  let body: Record<string, unknown>;
  try { body = await request.clone().json(); }
  catch { return Response.json({ error: "Requête invalide." }, { status: 400 }); }
  if (!body || typeof body !== "object" || body.provider !== "google") return denied();
  for (const field of ["callbackURL", "newUserCallbackURL", "errorCallbackURL"] as const) {
    if (!sameOriginCallback(body[field], request.url)) return denied();
  }
  // Managed password/signup/link/profile-delete endpoints remain unavailable.
  // OAuth state/origin checks and cookie clearing stay with the official SDK.
  return managedAuthHandler(request, path.split("/"));
});
