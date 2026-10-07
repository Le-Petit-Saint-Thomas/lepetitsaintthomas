import { logEvent, withRouteLog } from "@/lib/server-log";
import { timingSafeEqual } from "node:crypto";
import { gmailConfig, gmailCronSecret } from "@/lib/gmail/config";
import { synchronizeAllMailboxesMercurial } from "@/lib/imports/gmail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// The automatic 480-second batch preserves full extraction admission. The host
// follows its durable continuation receipt through separately bounded requests.
export const maxDuration = 600;

function validCronSecret(request: Request): boolean {
  const configured = gmailCronSecret();
  if (!configured) return false;
  const authorization = request.headers.get("authorization") ?? "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : request.headers.get("x-cron-secret") ?? "";
  const expected = Buffer.from(configured, "utf8");
  const actual = Buffer.from(supplied, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const GET = withRouteLog("gmail.cron", async function GET(request: Request): Promise<Response> {
  if (!validCronSecret(request)) {
    logEvent("authorization.denied", { outcome: "denied", stage: "authorization", reason: "unauthenticated", status: 401 });
    return Response.json({ error: "Cron non autorisé." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    gmailConfig(request.url);
    const result = await synchronizeAllMailboxesMercurial();
    const ok = result.failed === 0;
    logEvent("gmail.cron", { outcome: ok ? "success" : "failed", counts: result });
    return Response.json({ ok, ...result }, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logEvent("gmail.cron", { outcome: "failed", error });
    return Response.json({ error: "Synchronisation Gmail indisponible." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
});

export const POST = GET;
