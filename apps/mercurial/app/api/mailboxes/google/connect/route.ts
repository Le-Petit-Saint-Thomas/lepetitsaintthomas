import { logEvent, withRouteLog } from "@/lib/server-log";
import { requireApiSession } from "@/lib/auth-api";
import { createGmailOAuthAuthorizationURL } from "@/lib/gmail/oauth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export const GET = withRouteLog("gmail.connect", async function GET(request: Request): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;

  try {
    const url = await createGmailOAuthAuthorizationURL(authorization.session.user.id, request.url, new URL(request.url).searchParams.get("returnTo") ?? undefined);
    logEvent("gmail.connect", { outcome: "success", stage: "oauth_state" });
    return NextResponse.redirect(url);
  } catch (error) {
    logEvent("gmail.connect", { outcome: "failed", stage: "oauth_state", error });
    return Response.json({ error: "La connexion Gmail n'est pas configurée." }, { status: 503 });
  }
});
