import { requireApiSession } from "@/lib/auth-api";
import { postgresLedgerEnabled } from "@/lib/ledger-backend";
import { readPrivateOriginal } from "@/lib/private-storage";
import { readLedger } from "@/lib/store";
import { boundedJson, extractRemote, LIMITS, object } from "@/lib/invoice-shadow/evidence";
import { judgeRemote } from "@/lib/invoice-shadow/interpret";
import { cancelJob, newJob, runJob, sourceFor, type Job } from "@/lib/invoice-shadow/jobs";
import { shadowStore } from "@/lib/invoice-shadow/store";

export const runtime = "nodejs";
export const maxDuration = 120;
type Context = { params: Promise<{ id: string }> };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const crossOrigin = (request: Request) => Boolean(request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin);

async function scope(context: Context) {
  const authorization = await requireApiSession();
  if (authorization.response) return { response: authorization.response };
  if (process.env.INVOICE_SHADOW_ENABLED !== "1" || !postgresLedgerEnabled()) return { response: json({ error: "shadow_disabled" }, 503) };
  const userId = authorization.session.user.id;
  const ledger = await readLedger(userId);
  const { id } = await context.params;
  const document = ledger.documents.find((d) => d.id === id);
  if (!document || !ledger.establishmentId || ledger.demo) return { response: json({ error: "not_found" }, 404) };
  return { userId, ledger, document, tenantId: ledger.establishmentId };
}
function summary(job: Job | undefined) {
  if (!job) return json({ error: "not_found" }, 404);
  return json({ id: job.id, status: job.status, attempts: job.attempts, error: job.error,
    admission: "blocked", blockers: job.draft?.blockers, proposedLines: job.draft?.lines.length ?? 0 },
  ["queued", "running"].includes(job.status) ? 202 : 200);
}

/** Explicit, opt-in analysis of an already authenticated original. No Gmail cursor or ledger writes. */
export async function POST(request: Request, context: Context): Promise<Response> {
  if (crossOrigin(request)) return json({ error: "forbidden_origin" }, 403);
  if (request.body && request.headers.get("content-type")?.split(";")[0] !== "application/json") return json({ error: "json_required" }, 415);
  const s = await scope(context);
  if (s.response) return s.response;
  const engineRevision = process.env.INVOICE_EVIDENCE_REVISION;
  if (!engineRevision || !process.env.INVOICE_EVIDENCE_URL || !process.env.INVOICE_EVIDENCE_KEY || !process.env.TYPESAFE_API_KEY) return json({ error: "shadow_not_configured" }, 503);
  let expectedBuyer = "";
  try {
    const input = request.body ? object(await boundedJson(new Response(request.body), 1024, request.signal)) : {};
    if (Object.keys(input).some((key) => key !== "expectedBuyer") || (input.expectedBuyer !== undefined && (typeof input.expectedBuyer !== "string" || input.expectedBuyer.length > 200))) return json({ error: "invalid_input" }, 400);
    expectedBuyer = typeof input.expectedBuyer === "string" ? input.expectedBuyer.trim() : "";
  } catch { return json({ error: "invalid_input" }, 400); }
  try {
    const source = sourceFor(s.ledger!, s.document!, expectedBuyer, engineRevision);
    const job = await shadowStore.create(newJob(source));
    const result = await runJob(shadowStore, s.tenantId!, job.id, {
      signal: request.signal, extract: extractRemote, judge: judgeRemote,
      currentSource: async (captured) => {
        const current = await readLedger(s.userId!);
        const doc = current.documents.find((d) => d.id === captured.documentId);
        return doc && current.establishmentId === s.tenantId ? sourceFor(current, doc, expectedBuyer, engineRevision) : undefined;
      },
      readOriginal: async (captured, signal) => {
        signal.throwIfAborted();
        if (captured.tenantId !== s.tenantId || captured.documentId !== s.document!.id) throw new Error("shadow_scope_mismatch");
        return readPrivateOriginal(s.document!.storagePath, signal, LIMITS.bytes);
      },
    });
    return summary(result);
  } catch { return json({ error: "shadow_unavailable" }, 503); }
}

/** Private evidence export, scoped identically to the original download. No public-ledger leakage. */
export async function GET(request: Request, context: Context): Promise<Response> {
  const s = await scope(context);
  if (s.response) return s.response;
  const id = new URL(request.url).searchParams.get("job") ?? "";
  if (!/^[a-f0-9]{64}$/.test(id)) return json({ error: "invalid_job" }, 400);
  const job = await shadowStore.get(s.tenantId!, id);
  if (!job || job.source.documentId !== s.document!.id) return json({ error: "not_found" }, 404);
  const current = sourceFor(s.ledger!, s.document!, job.source.expectedBuyer, job.source.engineRevision);
  const superseded = current.sourceRevision !== job.source.sourceRevision;
  return json({ ...job, status: superseded ? "superseded" : job.status, admission: "blocked" });
}

export async function DELETE(request: Request, context: Context): Promise<Response> {
  if (crossOrigin(request)) return json({ error: "forbidden_origin" }, 403);
  const s = await scope(context);
  if (s.response) return s.response;
  const id = new URL(request.url).searchParams.get("job") ?? "";
  if (!/^[a-f0-9]{64}$/.test(id)) return json({ error: "invalid_job" }, 400);
  const job = await shadowStore.get(s.tenantId!, id);
  if (!job || job.source.documentId !== s.document!.id) return json({ error: "not_found" }, 404);
  return summary(await cancelJob(shadowStore, s.tenantId!, id));
}
