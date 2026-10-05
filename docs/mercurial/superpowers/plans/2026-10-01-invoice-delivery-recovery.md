# Mercurial V2 Invoice Delivery Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. The human will launch the workers; this research turn does not dispatch them.

**Goal:** Finish the bounded Preview acceptance with correctly admitted real-source prices and a verified inventory/Excel journey, without another unfocused provider benchmark.

**Architecture:** Keep the current Next.js web app, private R2 originals, PostgreSQL queue and direct DeepSeek Flash High profile. First repair compatibility of the existing visual party-proof path and add allowlisted request diagnostics. Prepare a source-layout alternative separately; integrate it only if the smaller path cannot meet source completeness.

**Tech Stack:** Node 22, pnpm 10.31.0, Next.js, TypeScript, Zod, Prisma with `@prisma/adapter-pg`, private R2. Existing pinned Python/Docling service is an optional later evidence component.

**Spec:** `docs/superpowers/specs/2026-10-01-invoice-delivery-recovery-research.md`. Read the existing goal objective and current SDD/evidence ledger as well; their accounting and operating history are not replaced by this plan.

## Global Constraints

- Authoritative starting source: `/Users/maximebourmaud/.codex/worktrees/mercurial-v2/mercurial`, `a0a425867f1cfb69af350e4b2e80ae64827c02bc`. Use separate `codex/` worktrees for independent workers.
- Node 22 and pnpm 10.31.0. Use root `pnpm test`, `pnpm mercurial:typecheck`, `pnpm mercurial:build` and `pnpm mercurial:verify:deployment`.
- “No Kimi, automatic fallback or repeated prompt experimentation.”
- “An abstention is not a successful extraction.”
- “Preserve all references and previous measurements.”
- “Never change David’s actual stock counts or derive stock from purchased quantities.”
- Accept only the restaurant buyer; explicit personal contact is allowed, personal/other-company buyer is excluded. Whole-source and adjacent-name safeguards remain.
- Direct Flash High remains the approved provider/model/effort. Freeze configuration before asynchronous work. Low/no thinking, method activation and further paid checks require an explicit later decision.
- No paid provider call, live queue/data mutation, deployment, infrastructure purchase or production change in Tasks 1–3. Existing keys are not needed for their fake-transport/source tests.
- Current cumulative accounting is 70 requests/5,991,548 ms against 80/6,300,000 ms; all prior holds/unknown usage remain counted. The approved High checks are consumed. No reset or inferred renewed authorization.
- Preserve historical issues and requested native inspections. No after-failure visual bypass, shadow-result promotion or confidence-only admission.
- Private originals, invoice text, identities, expected numeric answers and captures remain ignored. Implementers may inspect already-measured original evidence privately, not feed scorer answers into development or inference.
- One integrator owns `contracts.ts`, extraction `index.ts`, import-worker wiring, database schema/migrations, environment activation and publication. Workers do not edit those files concurrently.

## Review Focus

1. A bare personal/coaddressee line next to the restaurant must still prevent admission; only a literal attention/contact marker establishes the permitted contact. Task 1 pins this in whole-panel tests.
2. Date/postal formatting must preserve complete fields: a matching `Date facture` is neutral, while appended names, foreign frames and impossible/mismatched dates still veto. Task 1 pins the demonstrated mismatch and audits postal variants.
3. Continuation rows and interleaved blocks must not disappear or hide a competing recipient inside merchandise. Task 3 accounts for every source item in its proposal/probes.
4. HTTP 200 followed by partial/invalid JSON, client cancellation, or an expired lease must not produce a price or falsely claim known usage/completion. Tasks 2 and 4 verify diagnostics separately from assessment and fenced commits.
5. Newer incomplete prices, blank versus zero counts, and changed catalog data must not alter copied inventory prices or old Excel. Task 5 reuses existing evidence and exercises the actual accepted source journey.

---

## Task 1: Existing visual buyer-proof compatibility

**Owner:** Agent A. Independent worktree; may start immediately.

**Files:**
- Modify only if required: `apps/mercurial/lib/extraction-v2/visual-billing.ts`, `visual-source.ts`.
- Tests: `visual-billing.test.ts`, `visual-billing-admission.test.ts`, `visual-source.test.ts`, `visual-party-pipeline.test.ts`.
- Read, do not reinvent: current visual-mode commit/diff, `billing-support.ts`, `native-party-pipeline.test.ts`, `imports-v2/worker-profile.test.ts`.

**Interfaces:**
- Consume unchanged `ExtractedInvoice`, `AssessmentIdentity`, `VisualPartyObservation`.
- Preserve `neutralInvoiceMetadata(line: string, invoice: ExtractedInvoice): boolean`, `invoiceFramesAgree(text: string, number: string, strictFrame?: boolean, date?: string | null): boolean`, and `visualBillingCorroboration(invoice: ExtractedInvoice, identity: AssessmentIdentity)` result shape.
- Produce an independently reviewed compatibility repair and a private source-format audit; no provider/profile change or contract migration.

- [ ] **Step 1: Review the prepared `67e7620..a0a4258` change.** Record spec/quality findings for the pre-dispatch mode, entry validation/freeze and historical-obligation behavior. This is review of another implementer's code; do not call it live-qualified.
- [ ] **Step 2: Write the failing matching-date test.** Against a synthetic invoice dated `2026-09-01`, assert `Date facture : 01/09/2026` is neutral, and a complete ancillary panel containing it does not create an identity conflict. Keep `Date : ...` coverage.
- [ ] **Step 3: Add counterexamples.** Assert false/withheld for a different date, `31/02/2026`, matching date plus `Client: Autre Societe`, mixed metadata/identity cells, incompatible invoice reference, missing/partial buyer panel, unmarked personal name and conflicting legal IDs. Explicit restaurant contact remains permitted; a historical native obligation still vetoes visual evidence.
- [ ] **Step 4: Run RED.** `pnpm --filter @lpst/mercurial test lib/extraction-v2/visual-billing.test.ts lib/extraction-v2/visual-billing-admission.test.ts lib/extraction-v2/visual-source.test.ts` must fail on the new positive compatibility assertion for the demonstrated reason, with existing negative guards unchanged.
- [ ] **Step 5: Share the complete evidenced-date grammar.** Reuse the existing bounded field reader rather than stripping the word `facture`, accepting arbitrary date-like text, or deleting panel rows. Preserve whole-field matching and evidenced date agreement. Keep the existing public function signatures.
- [ ] **Step 6: Audit already-measured source formats privately.** Check the actual visual branch's number/date, issuer postal/legal formatting, buyer postal/contact fields, neighbouring blocks and full native conflict check. For another proved formatting mismatch, add a synthetic whole-field positive/negative pair before a narrow repair. If ownership is ambiguous, document it for Task 3; do not normalize it away.
- [ ] **Step 7: Run GREEN and typecheck.** The three RED files plus `visual-party-pipeline.test.ts`, `native-party-pipeline.test.ts` and `imports-v2/worker-profile.test.ts` must pass; `pnpm mercurial:typecheck` must exit 0.
- [ ] **Step 8: Commit and obtain fresh review.** Deliver commit SHA, RED/GREEN evidence, tested invariants, and remaining source incompatibilities. No real invoice content in the commit or public report.

## Task 2: Provider-stage diagnostics with existing retry ownership

**Owner:** Agent B. Independent worktree; may run alongside Task 1.

**Files:**
- Create: `apps/mercurial/lib/extraction-v2/provider-diagnostics.ts`, `provider-diagnostics.test.ts`.
- Modify: `provider.ts`, `role-provider.ts`, `native-party-atom-provider.ts`, `native-party-provider.ts`, `visual-party-provider.ts`, and their existing tests.
- Modify: `apps/mercurial/lib/server-log.ts`, `server-log.test.ts` for strictly allowlisted event fields.
- Read only: `provider-protocol.ts`, `model-profile.ts`, import task retry/fence code. Extraction entry and worker forwarding belong to Task 4.

**Interfaces:**
- Export `ProviderUsage = { inputTokens: number; outputTokens: number; reasoningTokens: number | null }`.
- Export `readProviderUsage(envelope: unknown, protocol: ModelProfile["protocol"]): ProviderUsage | null` from the new diagnostics module; accept only bounded nonnegative safe integers and reject inconsistent reasoning/output counts.
- Export `ProviderCallDiagnostic` with allowed stage, start/settle phase, fixed profile identifiers, `allocatedBudgetMs` at transport dispatch, observed HTTP/finish category, elapsed ms, byte count and nullable usage. No arbitrary strings, prompt/body/error/header objects or raw reasoning.
- Add optional `onProviderDiagnostic?: (event: ProviderCallDiagnostic) => void` to each adapter's server options; delivery is best effort and must not throw into business processing. Task 4 forwards one frozen per-extraction observer.

- [ ] **Step 1: Write usage/privacy tests.** Cover Chat Completions and Responses numeric usage, missing usage, negative/noninteger/oversized counts, reasoning greater than total output, and malicious extra fields. Only the explicit safe shape may escape.
- [ ] **Step 2: Write fake-transport lifecycle tests.** A clean HTTP 200, `length`, malformed JSON/schema, 500/503, refusal, body timeout after headers, abort before dispatch and unknown fetch outcome produce distinct start/settle evidence. No usage must become zero merely because it is absent. Started means a client dispatch attempt, not proof of provider receipt/billing.
- [ ] **Step 3: Write noninterference tests.** A diagnostic callback throwing, environment changing during source work, or an invalid usage field must not alter selected model, request bytes, parsed observations, errors/retries or admission. Assert no key, marker invoice text, response body or reasoning text appears in captured logs.
- [ ] **Step 4: Run RED.** `pnpm --filter @lpst/mercurial test lib/extraction-v2/provider-diagnostics.test.ts lib/server-log.test.ts` must fail because the new safe interface/events are absent.
- [ ] **Step 5: Implement the bounded safe reader and adapter events.** Record usage once the envelope is readable even when completion validation subsequently rejects it. Record only observed status/bytes; cancelled or unreadable body values remain unknown. Keep all provider request bodies, endpoints, deadlines, caps and model checks unchanged.
- [ ] **Step 6: Extend the runtime log allowlist.** Correlate with opaque tenant/document/job references; use typed provider stages and numeric counters. The observer must not add diagnostic fields to provider schemas, extracted financial/party evidence or business fingerprints.
- [ ] **Step 7: Run GREEN.** Run the new diagnostics and server-log tests, affected adapter tests, `provider-protocol.test.ts`, `direct-deepseek.test.ts`, `model-profile-pipeline.test.ts`; run `pnpm mercurial:typecheck`. Require zero new dispatches/retries in fake-transport counts.
- [ ] **Step 8: Commit and obtain fresh review.** Deliver safe event examples, behavior matrix, exact commit and focused verification. Explicitly state that no live transport reliability was measured.

## Task 3: Financial-observation audit and source-layout alternative

**Owner:** Agent C. Source-only design/probe task; may run alongside Tasks 1–2. It does not edit production validation or activate an engine.

**Files:**
- Read: `native-party-catalog.ts`, `native-party-atoms.ts`, `native-party-atom-billing.ts`, `native-party-billing.ts`, `native-party-atom-provider.ts`.
- Read: `provider.ts`, `pricing-v2/{assessment,unit-evidence,net-amount-evidence}.ts`, independent High diagnosis and already-measured financial observations; do not inspect reasoning content or numeric scorer answers.
- Read: `services/mercurial/invoice-evidence/{convert.py,worker.py,Dockerfile,requirements.txt}`, existing shadow contract/tests and private geometry-probe report.
- Create: `docs/superpowers/specs/2026-10-01-source-layout-boundaries.md` with sanitized conclusions; synthetic probes stay in a new ignored `.local/recovery-layout/` directory.

**Interfaces:**
- Consume the existing `NativePartyCatalog` and `NativePartySelectionV2` and the actual exported corroboration functions.
- Produce a reviewed decision document specifying complete source membership, continuation ownership, adjacent-block coverage and a compact source-ID projection. Define any proposed certificate/type fully in that document before an integrator authorizes implementation; no assumed runtime type is consumed by another task yet.
- Preserve old native/visual/shadow observation compatibility and permanent shadow vetoes.

- [ ] **Step 1: Audit separate financial/quantity blockers privately.** The local run also retained financial issues/incomplete reconciliation and an unestablished base quantity. Identify absent/conflicting quantity, pack/unit, charge, column or total evidence from already-measured observations versus originals. Record field paths/source IDs and reproduce shapes synthetically; distinguish model omission, true source absence and code calculation defect. Deliver a concrete minimal repair proposal for each recoverable defect to the integrator. A new party method must not be assumed to resolve these.
- [ ] **Step 2: Reproduce the existing source-function failures.** Simple table passes; single-column continuation, interleaved totals/shipping and their combination fail; competing recipient fails. Use synthetic shapes and no expected real prices or model response text.
- [ ] **Step 3: Add missing counterexamples.** Cover reordered catalog vs physical order, merged headers, footer text aligned with a product column, empty body/totals, an extra recipient inside a proposed continuation, and ambiguous multi-invoice page ownership. Record source items accounted/unaccounted per proposal.
- [ ] **Step 4: Specify one bounded alternative.** Prefer code reconstruction from verified native geometry if complete ownership can be established. Otherwise specify a prospective structured-evidence adapter preserving Docling spans/end offsets and separate OCR/native provenance. Tesseract word numbers are not table columns. An unsupported/ambiguous case must produce no positive certificate.
- [ ] **Step 5: Measure a compact projection offline.** Report per-section character counts and retained source coverage on synthetic equivalents of the 69-atom/48-baseline shape. Keep the full original catalog/hash/bindings on the server; do not drop nonblank residuals or source text. No token-savings/quality claim without a later measurement.
- [ ] **Step 6: Review the audit/alternative and document limits.** State the separate financial repairs needed, whether the layout design safely fixes each reproduced shape, which new source contract would be required, whether the existing visual method avoids this work for Preview, and whether measured local preprocessing warrants a persistent worker. Do not recommend a whole-stack rewrite.

No production geometry relaxation or Docling integration is part of this task. Its financial audit informs readiness; if the small visual/financial repairs are sufficient, the layout extension remains a deferred design rather than added release scope.

## Task 4: Integrate the smallest reviewed candidate

**Owner:** Single integrator after Tasks 1–2 and Task 3's financial audit; use the layout extension only if a demonstrated blocker remains.

**Files:**
- Modify: `apps/mercurial/lib/extraction-v2/index.ts`, `apps/mercurial/lib/imports-v2/index.ts` only for diagnostic forwarding/context, plus relevant pipeline/worker tests.
- Modify shared contracts/migrations only if a separately reviewed observation/layout design proves necessary; no speculative schema changes.
- Update: `docs/mercurial/mercurial-v2-operations.md`, `.env.example`, current progress/release records. Production secrets/environment are unchanged.

**Interfaces:**
- Consume Task 1's unchanged corroboration interfaces and Task 2's `ProviderCallDiagnostic` observer.
- Preserve `extractInvoices(source: PdfSource, dependencies?: ExtractionDependencies): Promise<ExtractionResult>`, `processNextImport(context, deps)` and `drainImports(context, options)` behavior and return contracts.
- Produce exact source/tree revision, clean independent review, immutable release package and an offline ready-to-qualify record.

- [ ] **Step 1: Integrate reviewed commits.** Inspect the combined diff and source-format audit. Keep one explicit pre-dispatch proof method; never route from a failed native answer. Do not activate it yet.
- [ ] **Step 1a: Resolve demonstrated financial defects before qualification.** Consume Task 3's field-level audit. For each recoverable observation/calculation defect, write the synthetic RED case in the owning financial/quantity/reconciliation test, make one narrow repair with independent review, and verify that unknown source quantities/packs and genuine global issues still withhold. Do not copy expected numeric answers into a prompt or rewrite references. Defer a general layout adapter if the small repairs suffice.
- [ ] **Step 2: Write forwarding/interference tests and run RED.** Verify actual default-worker fake transport emits correlated financial/party events under the same frozen profile, and a failed observer cannot affect assessment or lease outcome. Verify historical requested native inspection remains blocking under visual configuration.
- [ ] **Step 3: Implement forwarding and run GREEN.** Scope per-extraction events using existing opaque log context. Keep telemetry out of persistence fingerprints/model input. Use existing worker/PDF/party/assessment tests.
- [ ] **Step 4: Run consolidated verification once.** `pnpm test`, `pnpm mercurial:typecheck`, `pnpm mercurial:build`, `pnpm mercurial:verify:deployment` must pass. Identify skipped integrations. Reuse existing database evidence only if schema, transaction, commit/fence and tenant-scope behavior are unchanged; otherwise run `pnpm mercurial:test:v2:database` on its disposable synthetic databases.
- [ ] **Step 5: Obtain an independent whole-candidate review.** Reviewer checks buyer exclusion, opaque uncertainty, complete source membership, privacy, profile freeze, task retries and historical compatibility. Resolve concrete findings with focused tests before another full run.
- [ ] **Step 6: Freeze a new qualification binding.** Preserve all previous artifacts. The old harness is bound to the old source and must not silently accept this one. Prepare a versioned plan for one ordinary sentinel, the remaining frozen five only on success, and the existing isolated journey. Include proposed additional cumulative request/time bounds and retained holds.
- [ ] **Step 7: Request only the essential live decision when ready.** Present the concrete candidate, selected proof method, unchanged High profile, verification and exact proposed cumulative allowance. Existing headroom is not permission. No provider call or environment activation before that decision.

## Task 5: Bounded acceptance and release

**Owner:** Acceptance/release operator, after Task 4 review and an explicit new live authorization. This is not immediate research scope.

**Files/tools:** Existing frozen-five manifest, accounting ledger, private original mapping, immutable capture transport, ordinary V2 documents API, prepared journey/scorer, and sanitized publication procedure. Create new versioned evidence files only; no reference edits or consumed-score reuse.

**Interfaces:**
- Consume Task 4's exact candidate revision and approved live bounds.
- Produce independently scored fresh deployed prices, preserved request/usage accounting, isolated inventory/Excel evidence, reviewed public release and stable Preview handoff.

- [ ] **Step 1: Qualify the candidate runtime without inference.** Verify Node/render/native glyph/scan geometry, authenticated private originals, unauthenticated denial and temporary-session cleanup.
- [ ] **Step 2: Run the ordinary sentinel.** Use the already-measured source with correct printed values/conversion and a buyer-proof-only prior blocker, in an isolated authorized test namespace. Record actual dispatch events and every unknown outcome. If no independently correct usable price results, stop; retain evidence and return one diagnosed blocker.
- [ ] **Step 3: Complete the frozen five only after sentinel success.** Require 4/4 independently established prices, 2/2 exclusions, zero wrong admitted prices, visible missing/unconvertible lines, actual returned model identity and unchanged real stock. Keep source omissions and unattempted documents in denominators.
- [ ] **Step 4: Execute the existing genuine-price journey.** Verify the exact accepted source line appears in mercuriale and selectable inventory references, null counts stay null on reload, isolated count/save/reload works, and the actual workbook has correct numeric price/quantity/value/total and rounding/formulas. Historical exports and all outside stock remain unchanged.
- [ ] **Step 5: Publish reviewed code truthfully.** Use a sanitized tracked-tree commit based on the public release history; do not push private integration ancestry or ignored data. Candidate publication may precede acceptance if marked unqualified. Promote the stable Preview alias only after all required gates pass, then verify real Google/Gmail and private originals on its registered origin.
- [ ] **Step 6: Handoff.** State what David can do, exact source/deployment evidence, remaining Production configuration and broader-corpus qualification. A failed business check means the goal remains incomplete even if deployment and tests pass.

## Conditional Hetzner follow-up

Task 3 or measured backlog/OCR behavior must establish the need before provisioning. A separate worker plan should reuse `v2_import_task`, private R2 and Neon; specify worker identity/membership, one-document initial concurrency, supervision, health, stop-claiming/cancellation, deadline/lease relationships, pinned model/native runtime, deployment rollback and independent store restores. It must not move Google callbacks or deploy the whole web app as an incidental consequence. No VM purchase or production setup is authorized by this research plan.

## Execution handoff

Review the research/spec and preserve the supplied execution method: the human launches Agents A, B and C in separate worktrees, then one integrator. Copyable self-contained prompts live at `/Users/maximebourmaud/.codex/worktrees/mercurial-v2/mercurial/.local/delivery-research-20261001/agent-prompts.md`. Agents deliver commits and review evidence; they do not independently deploy or infer a fresh paid allowance. The optional layout/hosting design must not delay a smaller verified recovery.
