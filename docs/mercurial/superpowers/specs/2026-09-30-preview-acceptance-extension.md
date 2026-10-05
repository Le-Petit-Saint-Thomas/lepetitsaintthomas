# Focused Preview acceptance extension specification

Date: 2026-09-30. Reviewed by the controller against the active usable-Preview objective. This specification governs the two implementation tasks; private acceptance sources, reference answers and operator accounting remain ignored and outside product code.

## Outcome and boundaries

Make the actual V2 Preview import pipeline usable for the frozen five-source diagnostic/pilot, with a truthful comparison of DeepSeek v4.1 Flash Max and GPT 6 Luna Max. Root owns the single combined limit of **40 provider requests and 45 active inference minutes**, frozen inputs/references, shared fsynced accounting, authenticated Preview receipts and final acceptance evidence. These five informed sources do not constitute independent qualification. Production and broader qualification remain separate work.

Two connected product changes are necessary: model-aware transport and durable provenance; isolated worker processing plus deferred authenticated enqueue. No provider-budget database, proxy, dependency, migration, extraction-policy rewrite, UI change, credential rotation, fallback model or ignored operator-module import belongs in this extension.

Existing paths, established with Graft:

- `lib/extraction-v2/index.ts:230-460`: extraction/recovery orchestration; five provider adapters already accept `fetch`, but orchestration does not forward one common provider fetch/profile.
- `lib/extraction-v2/index.ts:185-210,403-423`, `native-party-billing.ts:282-312`, `visual-billing.ts:399-441`: model-dependent observation binding/corroboration.
- `lib/contracts.ts:214-217`, `lib/extraction-v2/response-schema.ts:5-14`: private server-owned source context, already omitted from strict provider schema.
- `lib/imports-v2/index.ts:210-310,477-515`: tenant-wide expired-task maintenance, atomic claim, worker invocation and drain state. `fingerprint.ts:4-18` intentionally excludes server provenance.
- `app/api/v2/documents/route.ts:29-82`, `app/api/v2/documents/[id]/retry/route.ts:7-18`: successful mutation currently schedules a whole-tenant drain.

All relative source paths above and below are under `apps/mercurial/` unless stated otherwise.

## Chosen design and alternatives

Use a small shared profile/envelope layer beneath the existing adapters, retain their source projection, bounded stream handling and local validators, and persist one model discriminator inside existing private source context. This minimizes changes to proven extraction semantics. A model-name substitution is invalid because the transports differ; a fully generic SDK or transport rewrite would add compatibility and retry risks without helping this goal.

Use HTTP deferred enqueue followed by the existing operator worker with a document allowlist. A server-side budget subsystem would be broader than requested; a targeted `after()` alone cannot directly share the local durable request counter. Deferred means this request schedules no worker; it does not reserve queue rows against other authorized drains.

## 1. One supported server-owned model profile

In `lib/contracts.ts`, export `extractionModelSchema = z.enum(["deepseek-v4.1-flash", "gpt-6-luna"])` and its inferred `ExtractionModel`. Add only `sourceContext.providerModel: extractionModelSchema.optional()` to persisted extraction JSON. No database migration is necessary.

Create `lib/extraction-v2/model-profile.ts` with:

```ts
type ModelProfile = Readonly<{
  model: ExtractionModel;
  protocol: "chat-completions" | "responses";
  endpoint: string;
  effort: "max";
}>;
resolveModelProfile(model?: ExtractionModel): ModelProfile;
persistedProviderModel(invoice: ExtractedInvoice): ExtractionModel | null;
```

`resolveModelProfile` selects from two immutable entries, never a caller-supplied URL/profile object. Explicit injected `model` wins; otherwise use server-only `OPENCODE_GO_MODEL`; an unset variable means Flash. An empty/unknown configured or runtime-injected value fails closed before provider dispatch. Resolve once at extraction start and pass the selected literal to every stage; environment changes during a run cannot split models.

| Model | Protocol/endpoint | Wire effort |
|---|---|---|
| `deepseek-v4.1-flash` | Chat Completions, `https://opencode.ai/zen/go/v1/chat/completions` | `thinking: {type: "enabled"}`, `reasoning_effort: "max"` |
| `gpt-6-luna` | Responses, `https://opencode.ai/zen/go/v1/responses` | `reasoning: {effort: "max"}` |

All provider options gain `model?: ExtractionModel`. `ExtractionDependencies` gains `model?: ExtractionModel` and `providerFetch?: typeof globalThis.fetch`; each default financial, guarded-role, native V1, native V2 atom and visual provider receives this same model and `fetch: providerFetch`. Keep legacy exported `inferWithDeepSeek` / `inferRolesWithDeepSeek` names for compatibility; documentation explains they dispatch the selected profile. Native V1 is a supported direct adapter even though production selects V2 atoms.

`ImportDependencies` gains those same two fields. Extend the existing `extract` callback options `Pick` to include them and forward both into the ordinary extraction call. This lets an ignored operator wrapper invoke `drainImports` with the exact app extraction/storage/persistence path and a provider-only accounted fetch. R2/Gmail fetches are never patched or intercepted by this seam. An operator may freeze a model explicitly without modifying global Preview configuration.

## 2. Protocol adaptation without changing evidence

Create `lib/extraction-v2/provider-protocol.ts` with shared pure helpers:

```ts
type ProviderPart = {type: "text"; text: string}
  | {type: "image_url"; image_url: {url: string}};
buildProviderRequest(profile: ModelProfile, system: string,
  content: readonly ProviderPart[], maxTokens: number): {endpoint: string; body: string};
parseProviderEnvelope(envelope: unknown, profile: ModelProfile):
  {model: ExtractionModel; text: string};
```

Flash request bytes keep current field order and values (`model`, `thinking`, `reasoning_effort`, `response_format`, `max_tokens`, `messages`). SYSTEM strings, schema instructions, content order, complete native text, atom/catalog projection, image data URLs and source hashes remain identical. No model-specific prompt tuning.

Luna maps the same system to a system `input` message with `input_text`; maps each user text/image in order to `input_text` / `input_image` with the identical `image_url`; sends `model`, `reasoning: {effort: "max"}`, `max_output_tokens`, `text: {format: {type: "json_object"}}`, and `stream: false`. Omit `thinking`, `reasoning_effort`, `temperature`, `messages`, `response_format` and `max_tokens`. This is generic JSON-object formatting; strict canonical local Zod validation remains authoritative. Never substitute `xhigh` or silently switch endpoint/model after rejection.

Luna envelope acceptance requires `object: "response"`, nonempty `id`, exact expected `model`, `status: "completed"`, no non-null `error`/`incomplete_details`, exactly one assistant message with `status: "completed"`, and exactly one content item of type `output_text` containing a string. Allow ancillary `reasoning` output items; reject other output types, tool calls, any refusal, multiple assistant messages, multiple text segments or a top-level `output_text` shortcut. Unknown harmless envelope metadata is allowed. Envelopes reporting incomplete/truncated completion are `incomplete`; explicit refusals are `suspended`; malformed/ambiguous envelopes are `invalid_response`. Chat envelopes also require exactly one clean `stop` choice and exact expected model; successful Flash request semantics remain unchanged.

Add `ProviderModelMismatchError extends ExtractionError` in `errors.ts`, fixed code `invalid_response` and safe message `Provider model does not match the selected profile`. Missing/wrong/unknown returned model uses this class. Exclude it from the initial financial schema-correction retry. It must never cause a model fallback, credential change or extra model-discovery request. Existing bounded correction/recovery dispatches remain unchanged and all traverse `providerFetch`; the protocol adapter itself performs exactly one fetch per invocation.

Preserve stage limits precisely:

| Stage | Output tokens | Envelope cap | Content cap | Stage timeout ceiling |
|---|---:|---:|---:|---:|
| Financial | 48,000 | 350,000 bytes | 240,000 existing string-length units | 180,000 ms |
| Guarded roles | 8,000 | 48,000 bytes | 32,000 existing string-length units | 60,000 ms |
| Native V1 / V2 / visual | 24,000 | 350,000 bytes | 240,000 bytes | 120,000 ms |

Native/visual request cap stays 30,000,000 bytes; all PDF/image/native-layout limits and total extraction deadline remain unchanged. Responses wrapper bytes count toward the same caps. Remaining deadlines constrain each invocation. Preserve AbortSignal propagation, active stream cancellation and timer cleanup. HTTP 401/402/403/429 stay suspended; other unsuccessful HTTP statuses stay network errors. No adapter-level retry.

## 3. Durable truthful provenance and admission

`parseCompleteResponse` receives the resolved model and reconstructs source context from the actual reader after every initial/corrected/recovered financial parse. It appends `providerModel` itself only after strict provider parsing; incoming JSON cannot provide `sourceContext` or a new top-level provenance field. Native/visual observation `model` is the actual validated envelope model, never a rewritten label. Role recovery preserves the same source context.

`persistedProviderModel` reads this private field only, never current environment or an observation's self-reported model. Missing field means historical Flash; a present unknown/null/malformed field yields `null` and cannot corroborate. The strict storage schema rejects it on parsed loading too. A historical record without provenance never becomes Luna-compatible because global configuration changed.

Replace fixed Flash comparisons in runtime native/visual binding and assessment corroboration with this server-owned expected model. Binding still requires all document/invoice/page/source/catalog/image matches. Retain valid foreign or `complete:false` native observations unchanged privately and retain mismatch vetoes; malformed observations remain safe failures. Existing source, financial, buyer, opaque-issue and completeness gates remain authoritative. A profile never grants admission.

The nested field is already outside strict provider schema; ensure it is absent from SYSTEM JSON schema, recovery payloads, source-only V2 selection requests, document/issue/mercuriale/inventory DTOs and workbook cells. Source-only V2 receives only its existing source projection and IDs: no buyer identity, financial interpretation or prior observations. Model provenance remains outside business fingerprinting and cannot manufacture a new business version.

## 4. Targeted queue draining and deferred HTTP mutation

Extend `ImportDependencies` with `documentIds?: readonly string[]`. Absence preserves the current whole-tenant drain. Supplied values are validated as at most 100 nonempty strings of at most 200 characters and deduplicated; invalid values fail before mutation. An explicit empty list matches nothing, never means all. Membership is still checked for empty and foreign-only lists.

Apply the normalized allowlist in the **same transaction** to (a) expired exhausted-task update and its document status updates, (b) atomic claim subquery and UPDATE, and (c) targeted pending count. Preserve establishment predicates everywhere, parameterized SQL, ordering, `FOR UPDATE SKIP LOCKED`, lease/fence behavior, backoff and task limits. Foreign/nonexistent IDs yield no matching claim or mutation. No selected task may cause unrelated expired tasks or documents to acquire a new revision/status/timestamp.

Keep the current tenant-wide suspended-task check in `drainImports`, including targeted calls: the allowlist must not bypass a known provider denial. `pending` counts only selected work when filtered; `suspended` retains its existing tenant-wide stop semantics. A suspension must be surfaced to the operator, not auto-cleared. Direct `processNextImport` retains its existing one-task semantics.

Extend `drainImportsBefore(context, deadline, options?: Pick<ImportDependencies, "documentIds">): Promise<void>`. Upload/retry `after()` passes `{documentIds: [receipt.documentId]}`. Derive this from the server receipt, never a client array, including deduplicated uploads. Maintain the returned callback promise and remaining deadline.

For both POST routes support one optional query parameter, `processing=auto|deferred`; absent means `auto`. More than one value, an empty value or any other literal returns authenticated 422 with code `invalid_processing_mode` before enqueue/retry/R2 mutation. Share parser `importProcessingMode(request: Request): "auto" | "deferred"` in `lib/imports-v2/route-budget.ts`. `deferred` executes the identical bounded authenticated enqueue/retry transaction and returns the unchanged 202 receipt, but never registers `after()` or starts extraction. Browser UI omits the parameter and keeps its current flow. Auth, membership, origin protection, file validation, duplicate semantics and retry eligibility are unchanged.

## 5. Acceptance evidence and operator boundary

Required offline evidence includes paired actual-reader synthetic PDF tests through every relevant recovery branch; captured Flash/Luna transport equivalence; strict model/schema/refusal/truncation/overflow/cancellation negatives; schema/JSON persistence and fresh-process reassessment; public/recovery/source-only serialization exclusions; and real PostgreSQL two-tenant, queued/expired/unrelated/concurrent worker tests. No fake returned extraction can stand in for actual app extraction in the pilot.

Root will upload the frozen PDFs to authenticated Preview HTTP with `processing=deferred`, preserve receipts, and run `drainImports(context, {documentIds: frozenReturnedIds, model: chosenModel, providerFetch: accountedFetch, ...boundedOptions})` locally against the Preview backend. Default storage reads actual private originals and default transactions persist actual observations/prices. Root ensures other Preview cron/manual/operator drains cannot claim these five queued documents during supervised processing; queue-only is not an exclusive reservation. Shared accounting must reserve/fsync before each network attempt, include every stage/recovery/failure and concurrent branch, stop before either combined cap, and never reset between comparison and pilot. The product contains no knowledge of the ignored accounting implementation.

Live HTTP/Max/image/JSON-object entitlement remains unverified until the authorized pilot. Report compatibility failure as such, not model quality. Reports state local inference-worker location and actual cloud storage/database/UI receipts; do not claim inference ran in a Vercel function. Then root verifies real prices, import visibility, inventory/count distinction and exported Excel through the existing Preview flows, preserving all frozen denominators and excluded cases.

## Self-review and remaining assumptions

- Both protocols cover financial, roles, native V1, native V2 and visual paths with one frozen profile and provider-fetch seam; no hidden runtime default is consulted for persisted reassessment.
- Provenance uses existing private context and is excluded from provider/recovery/public/business fingerprint boundaries; malformed values fail closed. No migration or dependency is required.
- Model absence/drift now fails for financial/role envelopes that previously did not enforce model presence; synthetic fixtures must return realistic envelope models. This intentional hardening is required for truthful comparison.
- The queue filter covers maintenance as well as claim; empty/foreign selections preserve membership checks, and tenant suspension remains a stop. Deferred enqueue alone does not exclude competing workers: root must verify operational isolation before inference.
- All required behaviors map to the two plan tasks. No private reference, live entitlement, model accuracy or Preview business acceptance is claimed by this design.
