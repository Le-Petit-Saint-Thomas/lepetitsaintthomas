# Mercurial E2E admission repair implementation plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task by task. Steps use checkbox syntax for tracking.

**Goal:** Admit a correctly corroborated purchase through fresh extraction, inventory counting and immutable Excel export, and resume the protected scheduler after qualification.

**Architecture:** Retain the current native header, source ownership and complete recipient validators. Match complete repeated issuer panels to the independently validated native header, allowing its separate activity-code cell to stay outside a visual panel, and compare complete ancillary text across visual wrapping. Account for explicit zero discount/freight summaries without synthesizing charges. Retry an incomplete/invalid visual response at most once inside the original deadline, retaining existing abstention and hard-limit behavior. A payment-row enumeration may be absent visually only after its single native settlement row is fully validated.

**Tech stack:** Node 22, pnpm 11.28.4, TypeScript, Vitest 5, Prisma/PostgreSQL 18, Next.js, protected Pulumi scheduler.

**Spec:** `apps/mercurial/AGENTS.md`, `docs/operations/mercurial-production.md` (PDF release and recovery); private unchanged-source E2E evidence is retained outside version control.

## Global constraints

- Preserve raw financial/visual observations, private original bytes and all applied migration bytes.
- Require complete source ownership, configured buyer identity, whole recipient and independently corroborated issuer evidence.
- Keep real PDFs, credentials, expected real answers and provider captures in ignored or durable private storage.
- Use a disposable database for E2E stock/export writes; never copy purchased quantity into stock.
- Retain one protected scheduler, the shared deployment lock and reviewed saved Pulumi plans.

## Review focus

- Repeated issuer panels with a conflicting address or legal identity remain held.
- Reflowed ancillary fields with omitted or appended identity text remain held.
- Settlement amount, due date, account holder and bank changes remain held.
- Missing source headers or foreign page ownership cannot supply ancillary authority.
- Fresh provider completion must produce ready prices before inventory/export success is claimed.

### Task 1: Source-bound repeated and reflowed panels

**Files:** Modify `apps/mercurial/lib/extraction/visual-billing.ts`; test `apps/mercurial/lib/extraction/paired-party-header.test.ts`.

**Interfaces:** Keep `visualBillingCorroboration(invoice: ExtractedInvoice, identity: AssessmentIdentity)` unchanged. Its supported result remains candidate corroboration, subject to the existing server source verifier.

- [x] Add synthetic regressions for repeated issuer panels, whole reflowed sales terms and a single settlement row whose visual enumeration is omitted. Assert unchanged observations.
- [x] Add negative cases covering every review-focus source/identity/payment boundary.
- [x] Run `pnpm --filter @lpst/mercurial exec vitest run lib/extraction/paired-party-header.test.ts`; observe the new positive cases fail for the current veto.
- [x] Account for complete source-matching repeated issuer panels and reflowed ancillary text, the separate activity-code cell, and validated settlement metadata; keep all identity/account/payment values exact. Add zero-summary handling and bounded incomplete/invalid visual reinspection found during fresh qualification.
- [x] Run focused extraction regressions, `pnpm mercurial:typecheck` and `pnpm mercurial:verify:database`; require all checks pass.
- [x] Obtain a fresh admission review and fix its legal-ID finding through failing/passing regressions and the full suite. Freeze the qualified source locally while operational release remains in progress.

### Task 2: Fresh qualification and controlled release

**Files:** Private E2E runner/captures and durable operator report; update the production runbook with actual release evidence when applicable.

**Interfaces:** Ordinary `enqueuePdf`/`drainImports` and inventory/export services, authenticated HTTP routes and the existing protected deployment/scheduler contracts.

- [x] Reassess the unchanged retained observation for diagnosis only; do not substitute it for live qualification.
- [x] Run a fresh real-provider import of the unchanged original in disposable PostgreSQL; verify all expected quantities, prices and totals from independently reviewed private evidence.
- [x] Exercise genuine-price inventory counting, uncounted rejection, immutable export and Excel download; repeat voucher/limit cases and representative purchase qualification.
- [x] Build and verify the actual Linux amd64 deployment artifact and freeze the qualified source patch privately.
- [x] Publish only after representative release qualification and protected operational gates pass.
- [x] Roll out through the existing protected helper, verify authenticated production reads and use existing owner recovery for eligible held documents.
- [ ] After Google credentials refresh, save/inspect/apply only the intended protected scheduler update; run its service while paused, then activate and verify later continuation.
- [x] Preserve prior measurements and report actual outcomes and unresolved external gates without claiming them passed.

**Qualification scope:** Use available retained wine, coffee and meat originals plus exclusion/limit controls for this bounded repair. Historical produce/atelier originals are unavailable; record those coverage gaps without changing the frozen 39-line/117-value benchmark or claiming full-corpus business acceptance. Fresh measurements remain separate from saved reassessments, and held/failed rows never qualify ready prices.

**Current outcome:** PR #59 merged the frozen qualified tree, and the matching original Linux amd64 image is published and live at `87e3de8c09c076060d9d43ea0ae9fb25fdae122e`. All 3,944 database tests and 59 independent available-source checks pass. Live authenticated business reads, retained-original hashing and actual-container native diagnostics pass; temporary verification material is removed. Two audited owner recoveries complete with preserved history and visible legitimate holds. The installed mailbox service ended with `Result=exit-code` after two successful continuation calls and one failed call; its timer remains paused. Protected activation and later continuation remain pending. Produce/atelier formats and the original full-corpus benchmark remain unqualified; prior measurements are preserved privately.

### Task 3: Batch failure reporting found during production qualification

The first controlled host run preserved two newly failed documents, then showed that later batches count retained terminal failures as fresh operational failures. Keep the timer paused while repairing this behavior; all failed documents, limits, attempts, originals and public error counts remain intact. Active suspension and new provider/collection failures must still block their batch.

- [x] Reproduce the historical-failure counting error in disposable PostgreSQL before implementation (three failing assertions).
- [x] Count current failures using tenant-bound identity/revision snapshots and acknowledged attempt outcomes, including newly re-failed existing IDs, queued transient failures, concurrent ordinary repair and persistent suspension. Refunded claims and old backoff errors do not become fresh failures.
- [x] Require focused and complete database qualification, review and typechecking: 79 focused tests and all 3,955 database-enabled tests pass, with genuine fresh/guarded migrations and immutable checksums. The review's transient-failure finding is resolved.
- [ ] Qualify the original Linux artifact and retain matching publication proof.
- [ ] Repair the observed screening boundary if an application/infrastructure cause is established; preserve its actual diagnostic evidence.
- [ ] Deploy the qualified follow-up, rerun the installed service while paused, and activate only after its qualification and observed continuation.
