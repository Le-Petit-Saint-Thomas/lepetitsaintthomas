import { logEvent, withRouteLog } from "@/lib/server-log";
import { requireApiSession } from "@/lib/auth-api";
import { matchProductWithTypeSafe } from "@/lib/ai/typesafe";
import { matchEstablishmentLedger } from "@/lib/auto-match";

export const runtime = "nodejs";
export const maxDuration = 60;

function typeSafeMatcher() {
  return process.env.TYPESAFE_API_KEY?.trim() ? matchProductWithTypeSafe : undefined;
}

export const POST = withRouteLog("ledger.match", async function POST(): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;

  try {
    const summary = await matchEstablishmentLedger(authorization.session.user.id, { matchProduct: typeSafeMatcher() });
    return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    logEvent("ledger.match", { outcome: "failed", stage: "matching", error });
    return Response.json({ error: "Rattachement indisponible. Réessayez plus tard." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }
});
