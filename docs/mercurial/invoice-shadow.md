# Invoice evidence: bounded shadow implementation

## Safety boundary (not a production-write rollout)

This is a **working, opt-in PDF analysis path**, not a replacement Gmail sync or an approval UI.
`INVOICE_SHADOW_ENABLED` defaults to `0`. Enabling it enables analysis only: every draft has
`pipeline: "shadow-v1"`, `admission: "blocked"` and `shadow_only`. There is no shadow-to-ledger
commit/approval endpoint and no configuration that enables one.

- `lib/invoice-shadow/` can read an authenticated original and write **only** `DurableTask` records
  of kind `invoice-shadow-v1`. It cannot create products, price observations, stocks or snapshots.
- The existing `lib/acceptance.ts` gate also rejects shadow provenance if someone mistakenly copies
  a shadow record into a legacy line/document and changes its status. Price reads require a confirmed
  invoice parent, no duplicate/reconciliation block, and a confirmed unblocked line. An orphan line is
  not a price. Product matching never clears review status/reasons; only already-confirmed legacy
  lines can auto-create catalogue products.
- Required legacy classification/line-verification failures now leave priced lines in review, rather
  than allowing matching to promote them. This is intentionally conservative; previously exposed prices
  whose parent is still in review are no longer eligible. No historical source, stock or closed snapshot
  is rewritten by this change.
- OAuth, Gmail listing/cursors, R2/Blob original storage, ledger revisions and normal Gmail routes are
  unchanged. Analysis is explicitly requested on **stored originals**, including failed/review invoices.
  No automatic mailbox-wide replay, new document provider, live deployment or write rollout is included.

Paths below are relative to `apps/mercurial/` unless stated otherwise.

## Implemented path

```text
session -> tenant's stored document -> durable shadow job
  -> private evidence service: bounded Docling structural PDF conversion
       + independent per-page Poppler/Tesseract recovery
  -> canonical pages / cells / spans / bbox origins / source channels
  -> scoped, pinned Jev Choice questions over occurrence-addressed candidates
  -> deterministic calendar / decimal / price-base / unit / pack normalization
  -> immutable-versioned diagnostic draft + exact request/response artifacts
  -> BLOCKED (never the authoritative ledger)
```

The service keeps native and OCR evidence separate and identifies a preferred channel per page.
The candidate builder consumes one channel, not a concatenation that double-counts rows. It retains
page/table/row/column and occurrence IDs, explicit bbox units (PDF points vs OCR pixels), coordinate
origin and source-page canvas dimensions when available; Jev chooses supplied spans rather than generating amounts.
An absent field, invalid/out-of-domain choice, missing response or unpinned response model cannot pass.
Header candidates explicitly include both document ends. Caps are visible blockers or failures, never
silent completeness claims. Confidence 0.85 is a **shadow routing knob, not an accuracy guarantee**.

Normalization handles kg/g/L/cl/ml/piece, price per N billed units, bottle contents and pack/case count ×
content. Weight/volume billing never multiplies descriptive packaging a second time. Code checks line
net arithmetic and grand-HT reconciliation. Ambiguous bases, discounts not explained by that equation,
assets, services, fees, non-EUR, unknown buyer/date/identity, truncation and partial extraction remain
blocked. Mixed-tax documents are not labelled wrong simply for containing exempt bases; detailed tax,
global allowances, credits/reissues and native e-invoice semantics still need qualification/extension.

## Jev SDK compatibility

Both app integrations use the official [`@typesafe-ai/sdk`](https://docs.typesafe.ai/sdk/javascript),
pinned to **0.6.0** in `apps/mercurial/package.json` and the lockfile. `choice` / `noul` builders and inferred
answers replace the legacy handwritten client/answer shapes; shadow requests/results use SDK types.
Prompts, candidate/state payloads, thresholds, deterministic normalization and admission gates are unchanged.
The [versioned client](https://github.com/typesafe-ai/typesafe-sdk-js/blob/v0.6.0/src/client.ts) and
[types](https://github.com/typesafe-ai/typesafe-sdk-js/blob/v0.6.0/src/types.ts) define transport defaults.

- Legacy `lib/ai/typesafe.ts` keeps `jev-latest`, 30 s **per attempt** and two SDK retries (408/429/5xx,
  connection failures and timeouts, including SDK backoff/Retry-After). Import cancellation still stops
  the caller's wait/publication; it does not newly cancel that legacy SDK request. Missing/failed evidence
  still refuses confirmation. Tests inject a real SDK client with a synthetic `fetch`, not a fake API shape.
- Shadow `lib/invoice-shadow/interpret.ts` keeps `jev-1.13.0`, the fixed API origin, 25 s through body
  delivery, caller cancellation and **zero retries**. The SDK's default two retries must not silently
  rebill an uncertain checkpointed call. Serialized request identities and raw response/usage artifacts
  are preserved, including replay of older artifacts without usage.
- A small shadow `fetch` adapter is necessary: SDK 0.6.0 follows redirects and buffers the full response,
  even with `asResponse()`. The adapter refuses redirects, caps the incoming stream at 1 MiB **before**
  SDK buffering, and discards non-success bodies. SDK errors map back to sanitized job codes. SDK owns
  authentication headers, request serialization, response parsing and timeouts; no handwritten API client remains.
- Both clients explicitly disable SDK logging: `TYPESAFE_LOG_LEVEL=debug` would otherwise log private
  bodies (credential-header redaction does not redact invoice content). SDK answer types are compile-time
  only, so shadow model/domain/distribution/completeness validation remains mandatory.

Synthetic SDK regressions live in `lib/ai/typesafe.test.ts` and
`lib/invoice-shadow/interpret-sdk.test.ts`: pre-migration request hashes, retry/default differences,
stream bounds/cancellation, privacy, missing evidence, durable artifacts and refusal to rebill.
No SDK migration enables shadow analysis/writes or requires a corpus replay.

## Private service contract

`services/mercurial/invoice-evidence/` at the repository root contains the Dockerfile, restricted build context,
local/private Compose contract, converter, HTTP server and tests. **Shipping those files does not deploy it.**
It has no Gmail, database, R2, Blob or Jev credentials. Only the app calls Jev; the worker never sends
private bytes to a third-party API. No URL/file-path input is accepted by the worker.

- `POST /v1/extract`, `Authorization: Bearer <INVOICE_EVIDENCE_KEY>`, `Content-Type: application/pdf`,
  `X-Content-SHA256: <sha256>`, binary body.
- Key must have at least 32 characters. Both processes must use the same `INVOICE_EVIDENCE_REVISION`
  identifying the approved **image/config digest**. App rejects a mismatched hash/revision/schema.
- Docling **2.129.0** and public model commits are pinned in `requirements.txt` / `fetch_models.py`.
  Models are downloaded only at image build; runtime is offline. Model-file digest and engine versions
  accompany evidence. Record the final image digest/SBOM, including transitive packages and native OCR
  versions, before any qualification run; top-level pins alone are not a full transitive lock.
- One conversion at a time; busy requests return 429 instead of accumulating an in-memory queue.
- App original retrieval uses bounded streaming reads (R2, Blob or local), not an unbounded download
  followed by a size check. 12 MiB input, 10 pages, ≤2000 pt page dimensions **before loading models/rendering**, ≤2400 pixels per
  rendered OCR side, 1500 elements, 60,000 text characters, 4 MiB response. Oversized evidence fails,
  rather than silently omitting a last-page total.
- Upload deadline 10 s; conversion process-group deadline 65 s. Disconnect/timeout terminates render/OCR
  grandchildren too. Private temp files are removed on success, failure and cancellation. Native
  process diagnostics are not returned/logged with invoice content.
- The Compose contract uses non-root, read-only filesystem, 256 MiB tmpfs, 8 GiB RAM, 2 CPUs, 128 PIDs,
  no capabilities, no-new-privileges and loopback publishing. Native parser crashes/OOMs fail the job.
  An approved hosted deployment additionally needs TLS/private network access, egress denial, secure
  key distribution, patching, monitoring and data-retention controls. Do not expose the service publicly.

Build only, if needed (public dependencies/models are downloaded, no documents):

```sh
docker build -t invoice-evidence:shadow services/mercurial/invoice-evidence
```

Do **not** run/deploy the container against private documents without the separately approved operator
plan. A hosted service is outside Vercel; nothing assumes Python/native OCR binaries inside a function.
No hosting purchase or infrastructure deployment is performed by this change.

## App API (disabled until explicitly configured)

Requires PostgreSQL (the existing `durable_task` table), a session and a real tenant ledger. The JSON
local/demo backend is deliberately unsupported for this API. No new database migration is needed.
Configure server-side only:

```dotenv
INVOICE_SHADOW_ENABLED=1
INVOICE_EVIDENCE_URL=https://approved-private-service.example
INVOICE_EVIDENCE_KEY=<random service key>
INVOICE_EVIDENCE_REVISION=<pinned image/config identity>
TYPESAFE_API_KEY=<existing authorized provider key>
```

Plain HTTP is allowed only to loopback outside production. All private responses have `no-store`.
Mutations reject cross-origin requests; POST bodies must be JSON and ≤1 KiB. Tenant, source hash,
provider URL and admission state cannot be supplied by the caller. `expectedBuyer` is optional evidence
context, **never tenant authorization**; missing buyer identity stays a blocker.

```text
POST   /api/documents/<id>/shadow
       {"expectedBuyer":"Expected legal billed-to name"}
GET    /api/documents/<id>/shadow?job=<returned-job-id>
DELETE /api/documents/<id>/shadow?job=<returned-job-id>
```

POST runs one bounded pass and returns only a summary. GET is an **authenticated private JSON evidence
export** with candidates, raw judgments and proposed lines. DELETE fences an unfinished task; a remote
conversion already in progress may run until disconnect/deadline, but it cannot publish after fencing.
Do not put these exports in Git, telemetry, public URLs or PR attachments.

Statuses:

- `queued` / `running`: HTTP 202. Repeat the same POST to continue/recover after its lease expires.
- `succeeded`: the diagnostic draft is available; **still blocked**, never approved.
- `failed`: sanitized error code; no authoritative effects.
- `cancelled`: terminal for this job identity.
- `superseded`: the source document/lines changed during analysis. A new POST builds a new identity;
  GET also labels archived results superseded after later corrections.

A pass has a 95 s application deadline, 110 s lease and 120 s route lifetime, at most eight fresh Jev
calls, and a job has at most 12 passes. The initial scope is an operator-driven bounded workflow, not a
new cron or browser review queue. A source/schema/model/engine/context change must produce a new job key.

### Durability and replay

Job ID hashes tenant, document, original hash, source revision (document + its lines), buyer context,
engine revision and pipeline version. The existing original stays immutable. Progress uses atomic
PostgreSQL compare-and-swap on **tenant + kind + id + monotonic version in `cursor`**. It does not depend
on timestamp resolution. The application now uses the PostgreSQL TCP adapter with real transactions; shadow job CAS remains atomic SQL. No inference runs in a ledger
mutator. Concurrent enqueues adopt the existing job; stale leases/workers cannot overwrite newer work.

Extraction and each full scoped Jev request/response are checkpointed (3 MiB total job-artifact budget). Completed calls replay locally.
A request is recorded **before** it is sent; if a process dies or transport fails before the response is
saved, replay reports `uncertain_judgment_requires_operator` instead of silently rebilling it. This is
not an exactly-once guarantee from the model provider. An operator must inspect that private record and
approve a new versioned attempt if desired; this first scope deliberately has no generic reset/delete
API that discards the audit trail. Likewise, a permanently cancelled/exhausted job requires an explicitly
versioned follow-up, not a Gmail replay. There is no automatic retry storm or corpus rerun.

A source revision check protects diagnostic freshness, not a future atomic price commit. Any later
admission feature must compare the accepted source/draft revision **inside `mutateLedger`**, enforce the
same acceptance gate and preserve human correction events. Do not derive write permission from job success.

## Reproducible tests (synthetic only)

```sh
pnpm install --frozen-lockfile
pnpm --filter @repo/database build       # Generate client; no DB connection/migration
pnpm mercurial:typecheck
pnpm test
python3 -B -m unittest discover -s tools/mercurial/invoice-evaluation -v
# Use a disposable Python 3.12 venv for these small HTTP/process-boundary tests:
python -m pip install -r services/mercurial/invoice-evidence/requirements-test.txt
python -B -m unittest discover -s services/mercurial/invoice-evidence -v
```

CI runs those focused Python suites alongside the existing app/typecheck/build job. No paid model,
Gmail account, database, document upload, additional review pipeline or external OCR service is used.
Tests cover null/zero/date/line-total scoring, unique row alignment and unknown references; matching
cannot erase review; parent/shadow acceptance gates; tenant isolation, revision CAS, source corrections,
leased retries/replay, uncertain calls, cancellation, byte/page/pixel bounds and HTTP authorization.
The authenticated route test executes the real shadow runner/interpretation against synthetic extract
and Jev adapters and verifies unchanged authoritative data.

Optional **local-only** real-engine smoke, with the pinned Docling installation and approved cached
public model revisions laid out under `DOCLING_ARTIFACTS_PATH`:

```sh
HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 \
DOCLING_ARTIFACTS_PATH=/path/to/preloaded/models \
python -B services/mercurial/invoice-evidence/smoke.py
```

This generates a synthetic one-page PDF in a disposable directory and exercises real Docling grid/cell
extraction and independent Poppler/Tesseract. It never reads mailbox/corpus data or calls Jev. The engine
smoke is separate from lightweight CI because model loading/downloading is not necessary to test CAS,
acceptance and cancellation. Container execution and target-host resource/load testing are still operator
qualification steps; a local CPU smoke is not a production latency/accuracy claim.

## Repaired evaluation and reference qualification

`tools/mercurial/invoice-evaluation/score.py` supports the archived candidate/answer schema and a canonical
`{"documents":[...]}` prediction schema. It is a new version; predecessor evidence is never overwritten.

```sh
python3 -B tools/mercurial/invoice-evaluation/score.py "$PRIVATE_REFERENCE_DIR" "$PRIVATE_RUN_JSON" \
  --output "$NEW_PRIVATE_SCORE_JSON"
```

It opens only reference IDs explicitly present in the supplied run and refuses an existing output file.
ISO dates are parsed before anchored day-first dates and calendar-checked; archived two-digit years use
an explicit 20xx compatibility policy (new annotations must use ISO). Null labels are not zero or wrong
answers. Matched-field agreement and complete reference-row coverage have separate denominators.
One-to-one matching never uses numeric answers to select the matching row; ambiguous ties abstain, and
missing/extra predictions remain visible. Heuristic text matches are diagnostic, not qualified alignment.
Wrong **line totals** count alongside quantities/prices; wrong rows and wrong individual fields are
separate counts. Its `qualified_reference` flag concerns the **billed-numeric/header diagnostic only**:
buyer, invoice identity, units/packs/price bases and normalized prices still need end-to-end evaluation.
It is not a write-safety certificate. Accepted document-type decisions and accepted
invoice decisions are separate counts; non-invoices cannot inflate a write-safety denominator.

New reference records need source-row anchors, complete labelled coverage and independently adjudicated
critical fields. `independently_adjudicated` and `rows_complete` must be supported by actual annotation
records, not flipped to make a test pass. Existing agent-generated research references remain unqualified.
Already-exposed invoice page renders were independently corroborated during implementation; that is
**agent visual checking, not blinded human adjudication**. A disputed split-tax reference is not silently
replaced. Private checking notes/outputs remain outside Git; committed fixtures are entirely synthetic.

## Remaining rollout conditions

1. Separately approve hosting/TLS/egress/privacy/retention and deployment. Record the immutable image,
   engine/native/model versions and measure target-host limits and recovery under load.
2. Independently annotate/adjudicate complete price-relevant references. Keep previously exposed examples
   in development; freeze new supplier/template/time clusters before tuning. Do not reuse old matched-row
   percentages or the missing historical OCR/Jev row run as a qualification result.
3. Measure candidate coverage, row precision/recall, economic normalization, buyer/date/product identity,
   whole would-write errors, abstention and operational load. Structured e-invoices, non-PDF input,
   handwriting/rotation, credits/reissues, full taxes/discounts and broader units are not qualified here.
4. Qualify the actual review/correction workflow separately, including residual reviewer mistakes, audit
   revisions, stale results and duplicate policy. The integrated operator workflow is described in
   [Import privé](../README.md#import-privé); its local tests do not qualify shadow admission.
   Any newly introduced document/line approval action must also call `assertNotShadow` and preserve pipeline
   provenance. A new review UI must not become a shadow admission route.
5. Only after separately approved selective-risk/coverage criteria and a frozen end-to-end measurement may
   a future change add an admission/commit path. Reviewed writes and autonomous writes need distinct evidence.
   No “enable writes” flag exists in this implementation. Physical stock and closed snapshots remain untouched.
