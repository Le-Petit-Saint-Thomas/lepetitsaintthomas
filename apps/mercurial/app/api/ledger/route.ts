import { logEvent, withRouteLog } from "@/lib/server-log";
import { requireApiSession } from "@/lib/auth-api";
import { applyLedgerAction, type LedgerAction } from "@/lib/actions";
import { publicLedger } from "@/lib/public-ledger";
import { LedgerConflictError, readLedger } from "@/lib/store";

export const runtime = "nodejs";

export const GET = withRouteLog("ledger.read", async function GET(): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;

  return Response.json(publicLedger(await readLedger(authorization.session.user.id)));
});

export const POST = withRouteLog("ledger.write", async function POST(request: Request): Promise<Response> {
  const authorization = await requireApiSession();
  if (authorization.response) return authorization.response;

  try {
    const action = (await request.json()) as LedgerAction;
    return Response.json(publicLedger(await applyLedgerAction(action, authorization.session.user.id)));
  } catch (error) {
    logEvent("ledger.mutation", { outcome: "failed", stage: "mutation", error });
    return Response.json({ error: error instanceof LedgerConflictError ? "Écriture concurrente : actualisez et réessayez." : "Modification impossible. Vérifiez les valeurs et réessayez." }, { status: error instanceof LedgerConflictError ? 409 : 400 });
  }
});
