# Mercurial PDF fixes implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the diagnosed ingestion and admission blockers while preserving source evidence and tenant isolation.

**Architecture:** Keep existing durable Gmail and import queues. Fix admission before claims, drive bounded host continuation, use conservative complete-document screening, and repair observations at extraction time rather than weakening assessment. Keep recovery explicit and fenced.

**Tech Stack:** Node 22, pnpm 11.28.4, Next.js, Prisma/PostgreSQL, Vitest, Python host caller, systemd.

**Spec:** `docs/superpowers/specs/2026-10-07-mercurial-pdf-fixes.md`

## Global Constraints

- Use Node 22 and root pnpm 11.28.4; preserve applied migration bytes and composite tenant constraints.
- Originals, customer observations, credentials and benchmark captures stay in ignored `.local` paths.
- Clef classifications never establish financial or buyer proof; invalid source evidence remains blocking.
- Preserve runtime log allowlists, provider suspension, request reserves and import lease fencing.
- A successful synthetic test/build is not production qualification.

## Review Focus

- Claim latency crossing an extraction deadline must not turn unstarted work into a retry.
- Continuations must not loop forever on leases, backoff, suspended providers or collection failures.
- An uncertain or mixed document must not disappear through screening.
- A matching restaurant name in shipping/contact context must not become billing proof.
- A free-transport annotation must not hide a real freight charge or printed discount.
- Deferred uploads and retries must continue even without a connected Gmail mailbox.
- Relaxed recipient identity matching must still retain every actual printed name, postal field and legal identifier.

### Task 1: Worker budget admission

**Files:** `apps/mercurial/lib/imports/index.ts`, `apps/mercurial/lib/imports/*test.ts`, `apps/mercurial/lib/extraction/timeouts.ts` if necessary. **Interfaces:** Existing `drainImports(context, options)` and `processNextImport(context, dependencies)` receipts; preserve tenant-wide suspension and selected document scoping.

- [x] Reproduce the 50-second drain allocating `[14000, 1, 1, 1]`; add assertions that insufficient windows claim no tasks or consume attempts, and that a sufficient window processes normally.
- [x] Implement admission before a claim, including direct worker callers and invalid/negative budgets; preserve reserves and finish fencing.
- [x] Run focused worker/request-budget/database tests, record RED/GREEN evidence and return changed files for integration.

### Task 2: Automatic continuation

**Files:** `deploy/hetzner/scripts/sync-mercurial-mailboxes.py`, its executable tests, mailbox service/timer, and `apps/mercurial/lib/imports/gmail.ts` / cron route only if their result needs additional durable progress information. **Interfaces:** Existing authenticated cron `ok`, `continued`, `deferred`, `failed` result; consumes the worker without changing its claims.

- [x] Add executable host-caller tests for multiple successful continuations, quiescence, failures, bounded/no-progress exit and private output.
- [x] Implement bounded continuation with prompt subsequent host scheduling; retain one scheduler and secret-on-stdin transport.
- [x] Run transport/install/mailbox regressions and document the bounded catch-up behavior.
- [x] Continue stored upload/retry queues independently of connected Gmail under the same automatic deadline.

### Task 3: Complete-document screening

**Files:** `apps/mercurial/lib/extraction/index.ts`, `clef*.ts`, `clef-pipeline.test.ts`, relevant PDF and screening tests; preserve provider/financial contracts. **Interfaces:** Produces ordinary complete `ExtractionResult` observations for qualified non-invoices, retaining source-bound screening receipts; no prices or party proof.

- [x] Measure saved classifications against private originals and derive a conservative supported skip policy; uncertain `other`, possible invoices and services-only invoices retain inference.
- [x] Add failing tests for qualified skipping, ambiguous retention, complete documents over four pages, unreadable/mixed inputs and visible permanent PDF limits.
- [x] Implement and run screening/PDF/extraction regressions; record the measured qualification and remaining limits.

### Task 4: Buyer and visual source observations

**Files:** `apps/mercurial/lib/extraction/identity.ts`, `identity.test.ts`, `visual-party-provider.ts`, visual pipeline/support tests and the extraction inspection entrypoint if required (coordinate with Task 3). **Interfaces:** Existing configured `AssessmentIdentity` and source-bound visual inspection; assessment remains source-verifying.

- [x] Add failing alias and postal-record admission tests including foreign/contact/delivery counterexamples.
- [x] Reproduce the invalid rearranged frame privately and synthetically; test a fresh bounded source inspection and complete source-bound frame layouts.
- [x] Implement the owner's recipient policy and source-preserving prompt/repair; run identity and visual admission suites.

### Task 5: Non-billed transport and recovery

**Files:** Financial contracts/provider/schema/pricing tests as needed; fenced operator recovery in `lib/imports` and operator CLI; docs. **Interfaces:** Non-billed observations remain distinct from assessed billed adjustments. Recovery obtains a fresh observation without direct invoice JSON edits or ordinary retry semantics changes.

- [x] Add failing reconciliation tests for documented free transport versus billed freight/discounts; retain printed source evidence.
- [x] Implement the smallest source-supported representation and financial prompt changes, and verify existing charge behavior.
- [x] Add failing tenant/lease/completed-invoice recovery tests, implement explicit fresh extraction and document its safe operation.

### Task 6: Qualification and release preparation

**Files:** Private `.local/mercurial-pdf-fixes-20261007` evidence; operations runbook and concise durable project notes. **Interfaces:** Integrates Tasks 1–5 through normal extraction, assessment and persistence.

- [x] Run fresh diagnosed-original extraction and compare all merchandise values, party frames and totals with the PDFs; keep captures private.
- [x] Run complete Mercurial suite, disposable database verification, typecheck, synthetic build and deployment verifier, scheduler tests and root checks.
- [x] Request a fresh-context whole-change review, resolve important findings with regression tests and prepare a concrete release/recovery procedure.
- [x] Report actual qualification, remaining provider/limit failures and whether a reviewed release has reached production.

## Qualification outcome

- `pnpm mercurial:verify:database`: all 3,904 tests in 128 files pass, including disposable PostgreSQL fresh/guarded upgrades, all nine immutable migration checksums and no-op deployment guards.
- Typechecking, root checks, screening, infrastructure scheduler mocks, isolated Linux deployment tests and executable host/workflow tests pass. The original frozen-lockfile Linux amd64 Dockerfile builds successfully; deployment tracing verifies the isolated PDF reader, PNG/JPEG rendering and 17 authenticated boundaries. The actual read-only, network-isolated runner returns auth readiness 200 and anonymous inventory 401.
- The original wine PDF and unchanged real provider capture pass the complete extraction/assessment pipeline replay, with exact request-body equality, all three merchandise prices ready and quantities/totals matching the PDF. A separate final live attempt exhausted its shared 240-second deadline during required visual reinspection. Replay proves parser admission for those actual observations; it does not establish consistent live provider completion. All captures and originals remain private.
- A fresh whole-change review found five important issues. Each was reproduced before repair and regression-covered; the final review has no remaining findings. Deferred uploads/retries now continue without Gmail, while explicit postal/legal conflicts and incomplete evidence remain visible.
- No production image, scheduler, configuration, queue or invoice rows were changed during this implementation. The reviewed release and selected recovery procedure is in `docs/operations/mercurial-production.md`; activation remains separate from this local qualification.
