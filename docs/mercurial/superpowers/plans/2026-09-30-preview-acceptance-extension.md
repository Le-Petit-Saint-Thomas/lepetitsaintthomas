# Focused Preview acceptance extension implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Root coordinates isolated subagent implementation, focused task reviews and one final review. No implementation worker dispatches subagents.

**Goal:** Support a truthful two-model comparison and isolated actual Preview import of five frozen sources within root's combined accounting limits.

**Architecture:** Existing providers retain source projection, validators and bounded I/O while shared pure helpers select a supported protocol/profile. Server-owned provenance lives in existing private extraction JSON. Worker document allowlists and an authenticated deferred enqueue option separate cloud collection from the supervised operator extraction worker.

**Tech Stack:** Node 22, pnpm 10.31.0, TypeScript, Zod 4, Vitest, Next 16, Prisma PostgreSQL, existing fetch and R2 boundaries.

**Spec:** `docs/superpowers/specs/2026-09-30-preview-acceptance-extension.md`.

## Global constraints

- Node 22 and pnpm 10.31.0; no new dependency, migration, product budget database or proxy.
- Five frozen informed sources; root's single combined ceiling is 40 provider requests and 45 active inference minutes.
- Flash remains the absent-setting/legacy default. Luna is `gpt-6-luna`, Go Responses, nested literal `reasoning.effort: "max"`.
- No private corpus/reference reading for implementers; use existing synthetic PDF fixtures and fake fetch only.
- Preserve SYSTEM/schema/source/image semantics, stage caps/deadlines, cancellation, all admission vetoes and existing recovery count.
- No app import of ignored operator/accounting modules; no external provider/Gmail/R2 calls during implementation/tests.
- Task 1 owns the specified shared contract extension in its isolated worktree; root integrates its reviewed commit. No lockfile change is expected.

## Review focus

1. Responses can contain reasoning plus an assistant message: accept this real shape while rejecting multiple text outputs, tools and refusals (Task 1 protocol tests).
2. A Luna receipt loaded after configuration changes must remain Luna-bound, while absent/invalid provenance must not become an implicit model wildcard (Task 1 persistence tests).
3. A simultaneous native/financial branch or schema correction must not evade the injected fetch/accounting seam (Task 1 pipeline tests).
4. A targeted worker must leave unrelated exhausted leases, foreign tasks and concurrent claims untouched (Task 2 real PostgreSQL tests).
5. Deferred HTTP enqueue does not reserve a document from other workers, and an unrelated durable suspension still stops a targeted drain (Task 2 tests/documented operational precondition).

## Task 1 — model transport and private provenance

**Files**

- Create `apps/mercurial/lib/extraction-v2/model-profile.ts`, `provider-protocol.ts`, `model-profile.test.ts`, `provider-protocol.test.ts`, `model-profile-pipeline.test.ts`, `model-provenance.test.ts`.
- Modify `apps/mercurial/lib/contracts.ts:214-217` (Task 1 enum and optional private field).
- Modify `apps/mercurial/lib/extraction-v2/{provider,role-provider,native-party-provider,native-party-atom-provider,visual-party-provider}.ts`, `errors.ts`, `index.ts`, `native-party-billing.ts`, `visual-billing.ts` at the spec's spans.
- Modify existing provider tests plus `source-context.test.ts`, `native-party-pipeline.test.ts`, `visual-party-pipeline.test.ts` where fixtures/explicit assertions require the realistic model envelope.
- Modify `apps/mercurial/lib/imports-v2/index.ts:41-53,277-297` to forward model/fetch options; extend `service.test.ts` and `fingerprint.test.ts`.
- Update `docs/mercurial/mercurial-v2-operations.md` and concise durable `AGENTS.md` model/provenance notes after behavior is verified. The integrator owns any shared documentation conflict.

**Interfaces**

- Produce `ExtractionModel` and optional `ExtractedInvoice.sourceContext.providerModel` from `contracts.ts`.
- Produce `ModelProfile`, `resolveModelProfile(model?: ExtractionModel): ModelProfile` and `persistedProviderModel(invoice: ExtractedInvoice): ExtractionModel | null` from `model-profile.ts`.
- Produce `ProviderPart`, `buildProviderRequest(profile, system, content, maxTokens): {endpoint: string; body: string}` and `parseProviderEnvelope(envelope, profile): {model: ExtractionModel; text: string}` with exact typed parameters from the spec.
- Produce `ProviderModelMismatchError extends ExtractionError` with safe fixed `invalid_response` code/message; no added public error DTO.
- Extend all provider option interfaces with `model?: ExtractionModel`; extend `ExtractionDependencies` and `ImportDependencies` with `model?: ExtractionModel; providerFetch?: typeof globalThis.fetch`. The existing import `extract` callback receives both in its options Pick.
- Preserve all existing exported inference return types and callbacks, native/visual hashes and schema shapes other than the one private optional field.

- [ ] **1. Pin failing profile/protocol tests.** Add tests named `defaults_to_flash_and_rejects_unknown_profile`, `flash_wire_bytes_unchanged`, `luna_responses_maps_identical_ordered_source_parts`, `accepts_completed_response_with_reasoning`, and parameterized `rejects_ambiguous_or_unfinished_response`. Assert exact endpoints/body keys and literal `max`; identical SYSTEM, source strings, hashes and image data URL; all forbidden Chat-only Luna fields absent. Negative cases: missing/wrong/unknown model; wrong object/missing id; incomplete/failed envelope; non-null error/incomplete_details; refusal; zero/two assistant messages; two output_text items; tool-call output; top-level-only text; malformed JSON. Assert safe error code and one request in adapter tests.
- [ ] **2. Run the focused red tests.** `pnpm --filter @lpst/mercurial test lib/extraction-v2/model-profile.test.ts lib/extraction-v2/provider-protocol.test.ts`. Require behavioral assertion failures for the missing feature, not module-import, dependency or runtime errors. Minimal nonfunctional signatures may support the initial behavioral RED.
- [ ] **3. Implement the profile and pure envelope/request helpers.** Use the exact two-entry registry, strict runtime input validation and wire mappings in the spec. Add the specified shared contract extension in this same task. Keep metadata parsing permissive only outside the fields whose exact values authorize output; do not flatten or concatenate assistant outputs.
- [ ] **4. Add the all-stage adapter tests before wiring.** Parameterize financial/role/native V1/native V2/visual tests across both profiles. Assert token/cap/deadline values from the spec, genuine model returned in private observations, refusal suspension, wrong-model one-attempt failure, limit and abort cancellation, exact no-retry counts. Keep a byte-for-byte Flash body fixture/captured expectation for each stage. Test `complete:false` native/visual schema-valid receipts survive privately, malformed raw is rejected, and source-only V2 omits trusted buyer/financial/prior fields even when extra runtime input properties are supplied. Run `pnpm --filter @lpst/mercurial test lib/extraction-v2/provider.test.ts lib/extraction-v2/role-provider.test.ts lib/extraction-v2/native-party-provider.test.ts lib/extraction-v2/native-party-atom-provider.test.ts lib/extraction-v2/visual-party-provider.test.ts`; expect new Luna/profile assertions to fail initially.
- [ ] **5. Wire adapters and orchestration.** Retain each adapter's source projection, preflight, stream cap, deadline and schema parser; substitute only profile-specific body/envelope helpers and validate returned model. Resolve one profile at extraction entry and forward model/fetch to all default branches. Use validated actual model in observations. Pass resolved model into `parseCompleteResponse`, including corrected/recovered parses. Exempt `ProviderModelMismatchError` from initial financial correction; keep safe local malformed-observation behavior and all existing recovery branches. Replace fixed admission model comparisons with `persistedProviderModel`; do not change role/buyer/source validation logic.
- [ ] **6. Pin actual-reader and persistence controls.** In `model-profile-pipeline.test.ts`, reuse `nativePartyPdf`/actual `readPdf` and fake-fetch envelopes to run paired profiles through native V2 billing-only, native plus guarded roles, native plus financial recovery and visual fallback. Do not substitute handcrafted page geometry or final extraction for these paired controls. Assert same admitted outcomes/denominators, unchanged complete source/image hashes and IDs, model-specific wire/receipts, and every attempted stage visible through one injected fetch (including concurrent branches and initial schema correction). Add an actual-reader direct native V1 paired control. Wrong model/foreign binding never admits; refusal never invokes fallback.
- [ ] **7. Pin strict provenance boundaries.** In `model-provenance.test.ts`, test provider injection of `sourceContext.providerModel` and top-level `providerModel` fails strict parsing; generated provider schema/recovery/source-only requests omit provenance; source context survives extraction/assessed JSON roundtrip. Spawn a fresh Node/tsx process with the opposite `OPENCODE_GO_MODEL` to assess the saved synthetic Luna/Flash extraction with explicit synthetic identity: result stays bound to persisted model. Legacy absence accepts only Flash; unknown/null model fails schema and runtime corroboration; changing observation model fails without changing expected model. In `fingerprint.test.ts`, changing only model provenance preserves fingerprint. In real-DB `service.test.ts`, worker forwards model/fetch, writes the new field in private extraction JSON, preserves it on parse/reassessment and does not expose it in document/issue/mercuriale/inventory outputs.
- [ ] **8. Verify and document.** Run `pnpm --filter @lpst/mercurial test lib/extraction-v2 lib/imports-v2/fingerprint.test.ts`, then `pnpm mercurial:typecheck`. All must pass, and existing default Flash regressions must remain green. Document the server-only env/profile, legacy semantics, local worker location and provider-only fetch seam. Root runs `pnpm mercurial:test:v2:database` with Task 2 so real-DB assertions are executed, never represented by skipped tests.
- [ ] **9. Integration review/commit.** Review every production occurrence of `deepseek-v4.1-flash` with `graft grep` to ensure remaining literals are registry/legacy fallback, not hidden stage gates. The worker commits the Task 1 file set for independent review; root integrates the reviewed commit as `feat: support explicit extraction model profiles`; no private artifacts are staged.

## Task 2 — targeted workers and deferred authenticated enqueue

**Files**

- Modify `apps/mercurial/lib/imports-v2/index.ts:41-53,210-268,477-515`, `route-budget.ts:12-16`.
- Modify `apps/mercurial/app/api/v2/documents/route.ts:29-82` and `apps/mercurial/app/api/v2/documents/[id]/retry/route.ts:7-18`.
- Create `apps/mercurial/lib/imports-v2/route-budget.test.ts`; extend `apps/mercurial/lib/imports-v2/service.test.ts` and `apps/mercurial/app/api/v2/documents/routes.test.ts`.
- Update `docs/mercurial/mercurial-v2-api.md`, `docs/mercurial/mercurial-v2-operations.md` and concise durable `AGENTS.md` queue-scoping note. No tracker/UI change or Prisma schema migration.

**Interfaces**

- Consume Task 1 `ImportDependencies.model` and `.providerFetch` unchanged for operator use; they are never HTTP inputs.
- Add `ImportDependencies.documentIds?: readonly string[]`; both `processNextImport(context, deps)` and `drainImports(context, options)` retain return shapes.
- Extend `drainImportsBefore(context: AccessContext, deadline: number, options?: Pick<ImportDependencies, "documentIds">): Promise<void>`.
- Add `importProcessingMode(request: Request): "auto" | "deferred"` in `route-budget.ts`, exact `processing` query validation/error from spec. Both HTTP response bodies remain the current `ImportReceipt`.

- [ ] **1. Pin real PostgreSQL isolation tests.** In existing synthetic `service.test.ts`, add `targeted_worker_never_touches_other_queued_or_expired_documents`, `targeted_workers_claim_once_under_concurrency`, `targeted_empty_foreign_and_invalid_ids_never_expand_scope`, `targeted_drain_preserves_tenant_suspension`, and `unfiltered_worker_preserves_normal_drain`. Seed tenant A target plus an older unrelated queued task, unrelated expired exhausted task, unrelated reclaimable task, and tenant B target/expired task. Snapshot full task/document rows (status, revision, attempts, lease, updatedAt, issues) outside target; run target once and compare exact unchanged snapshots. Read/extract spies receive only the selected original. Targeted exhausted maintenance changes only its own selected row; normal drain still maintains/claims as before. Two concurrent same-target workers produce at most one extraction/lease increment; disjoint allowlists cannot cross-claim. Empty/foreign/nonexistent selections call membership checks, make no state changes and no extraction; malformed/oversized lists fail before mutation; duplicates do not duplicate attempts. Existing stale-worker fences stay covered.
- [ ] **2. Pin HTTP/default/deferred tests.** Extend both-route matrix in `routes.test.ts`: omitted/`auto` registers exactly one callback which calls drain with returned receipt ID and remaining deadline; deferred returns ordinary 202 receipt but no callback/drain/extraction; invalid/empty/repeated parameter fails authenticated 422 before enqueue/retry or storage mutation. Include unauthenticated and forbidden-origin deferred requests; existing protection remains effective. Assert dedup upload targets its returned existing document ID; HTTP cannot inject model/fetch/documentIds. In `route-budget.test.ts`, assert filter forwarding and exhausted deadline causes no worker invocation.
- [ ] **3. Run red tests.** `pnpm --filter @lpst/mercurial test lib/imports-v2/route-budget.test.ts app/api/v2/documents/routes.test.ts`; expect new targeting/deferred assertions to fail. Run `pnpm mercurial:test:v2:database` for the real-DB tests on its owned disposable container; new scoped-state assertions must fail against the old worker. Do not point the test command at Preview/Production.
- [ ] **4. Implement optional allowlist.** Normalize/validate at worker and drain entry; never treat `[]` as absent. Use `Prisma.sql`/`Prisma.join` parameters, a false predicate for an empty set, and establishment predicates for maintenance/claim. Reuse the same normalized selection for pending queries; retain tenant-wide suspension query and existing lease/fence/deadline semantics. Forward selection through `drainImportsBefore`. Do not add a new worker, queue table or executable budget integration.
- [ ] **5. Implement authenticated deferred mutation.** Parse processing mode inside the authenticated callback before any mutation. Existing upload/retry logic returns the receipt; schedule the target-ID callback only in auto mode. Keep callback promise, request deadline, status/body and browser request behavior. No new API for arbitrary worker selection.
- [ ] **6. Verify and document.** Run `pnpm --filter @lpst/mercurial test lib/imports-v2/route-budget.test.ts app/api/v2/documents/routes.test.ts`, `pnpm mercurial:test:v2:database`, and `pnpm mercurial:typecheck`. Require real database suite pass, not skip. Document exact query mode and target-ID operator options, global suspension behavior, and competing-worker precondition. Authenticated cloud receipts plus local worker execution must be described accurately.
- [ ] **7. Integration review/commit.** The worker commits the Task 2 file set for independent review; root integrates the reviewed commit as `feat: scope import workers and defer authenticated processing`. Review raw SQL for every maintenance/claim predicate; do not stage `.local` artifacts. Refresh Graft after the integrated code changes.

## Combined handoff and verification

- [ ] Root runs `pnpm test`, `pnpm mercurial:build`, `pnpm mercurial:verify:deployment` after both tasks and records the actual Node 22/runtime result. Repeat database tests only if integration changed their inputs.
- [ ] Root checks the final diff has no private source/reference/response/accounting code, secrets, lockfile drift, migration, accidental SYSTEM change or model fallback. Root owns the requested independent review and deployment process.
- [ ] Before any live attempt, root verifies frozen code/source IDs, deferred-mode deployment, absence of competing drain claims, shared durable accounting, exact selected profile and original/database access scope. These are operational prerequisites, not a new product subsystem.
- [ ] Root performs the authorized <=40-request / <=45-active-minute comparison and actual Preview pilot using the existing app worker and records HTTP receipts, local worker location, actual persisted results, inventory and Excel evidence. Model/transport entitlement failure remains a named failure; no default swap or expanded qualification is implied.

## Coverage self-review

Task 1 implements spec sections 1–3 and provider/accounting seams in section 5; Task 2 implements section 4 and cloud/operator handoff docs. Both tasks test every Review Focus item. Contract names/types match throughout; old public DTOs and fingerprints stay unchanged. Existing synthesis fixtures must gain valid envelope models where earlier financial/role tests omitted them. No placeholder implementation choice remains. Live entitlement, actual model quality, other-worker isolation and Preview business acceptance are explicitly root-owned evidence, not outcomes claimed by offline tests.
