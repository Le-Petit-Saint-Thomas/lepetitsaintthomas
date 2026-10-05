# Review Finding Provenance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve model observations while separating current eligibility review from financial readiness.

**Architecture:** Store typed server review findings beside provider issues. Recompute findings at assessment and retain all existing admission and financial guards. Keep provider request and response contracts unchanged.

**Tech Stack:** TypeScript, Zod, Vitest, pnpm 10.31.0, Node 22.

**Spec:** `docs/superpowers/specs/2026-09-30-review-finding-provenance.md`

## Global Constraints

- Use DeepSeek v4.1 Flash, enabled thinking, max reasoning effort; no provider calls in this task.
- Provider issues remain verbatim; never retrospectively strip old issue strings.
- Only user-confirmed restaurant buyers qualify; David as explicitly labelled contact remains allowed. Personal buyers, CFB and ambiguous recipients stay withheld.
- Keep native and model evidence distinct. No new source authority, retries, limits, database migration or business-data writes.
- Preserve provider response JSON schema and recovery request bytes by projecting internal-only fields out.
- Work in the existing integration checkout. Private data and reports stay ignored; tests use synthetic documents only. Do not inspect the fresh holdout.

## Review Focus

- Stale or empty persisted findings cannot hide a currently unresolved party or financial problem.
- A provider issue identical to an application review message cannot be silently cleared.
- Numerically balanced but source-inconsistent financial observations cannot become ready.
- A local quantity/basis gap cannot block a different complete row.
- New internal metadata cannot reach a provider request or enter through a provider response.

### Task 1: Separate server findings from provider issues

**Files:**
- Modify `apps/mercurial/lib/contracts.ts`, `apps/mercurial/lib/extraction-v2/review.ts`, `apps/mercurial/lib/extraction-v2/index.ts`, `apps/mercurial/lib/extraction-v2/response-schema.ts`, `apps/mercurial/lib/pricing-v2/assessment.ts`.
- Add `apps/mercurial/lib/extraction-v2/review-provenance.test.ts`; update existing extraction/assessment/provider assertions that intentionally describe the old derived-message placement.
- Document the new field in the relevant existing V2 API/operations documentation only where needed.

**Interfaces:**
- Export a shared `reviewFindingSchema` and its inferred `ReviewFinding` type from contracts. Preserve the existing review fields, add required `scope: "eligibility" | "financial"`, and add optional `reviewFindings: ReviewFinding[]` on extracted invoices.
- `reviewFindings(invoice, identity)` retains all existing codes and finding conditions. Mark `document_role`, source role conflicts, `billing_role` and `identity_missing` as eligibility; all other findings as financial.
- At extraction completion attach the current findings without changing `issues`. Project `scope` out of the prior-review payload sent for recovery. Explicitly omit `reviewFindings` from the strict provider invoice schema.
- `assessInvoice` recomputes findings, refreshes the returned audit snapshot and passes current financial blockers to `reconcile`. Keep provider issues and all existing arithmetic checks. If arithmetic matches but a current financial finding has `blocksInvoice: true`, reconciliation is incomplete. Include `review_invoice_financial_issues` in assessment reasons for that blocker. Eligibility findings alone do not change arithmetic reconciliation or relax eligibility.

- [ ] **Step 1: Write failing behavioral tests.** Pin unresolved billing to `status: "indeterminate"`, matched arithmetic and zero ready prices while `issues` remains `[]` and billing findings have eligibility scope. Test that matched sums with a tax-inclusive net citation remain non-ready, that raw provider issues (including a review-message lookalike) are preserved, stale findings cannot override recomputed checks, and absent historical metadata parses. Pin a two-row local-unit-gap case to one ready row. Test provider injection rejection and request-schema/recovery-payload parity.
- [ ] **Step 2: Run the new focused test file before implementation.** Save the expected behavioral failures in the task report. Existing functions/schema should fail the new provenance assertions; do not accept fixture or import errors as RED evidence.
- [ ] **Step 3: Implement the interfaces above.** Keep the change local to review provenance; preserve unchanged raw observations, role recovery, source context, admission policy, limits and provider calls.
- [ ] **Step 4: Run focused extraction/pricing tests and `pnpm mercurial:typecheck`.** Update old assertions only for intentional provenance/reconciliation semantics. Confirm all financial and buyer-policy regressions remain covered.
- [ ] **Step 5: Run `pnpm mercurial:test:v2:database` once for the finished candidate.** Record fresh/populated migration checks, test count and any failures. Self-review and commit the implementation plus tests. Root owns build, deployment verification and independent final review.

### Task 2: Verify and publish the reviewed repair

**Files:** Operations documentation and private release evidence; no new product behavior.

**Interfaces:** Consume the complete Task 1 commit and independent review. Follow the existing sanitized publication ancestry and Preview release procedure; never push integration history.

- [ ] **Step 1: Obtain one independent whole-change review** covering spec compliance, financial vetoes, provenance and request compatibility. Address material findings and rerun affected checks.
- [ ] **Step 2: Run `pnpm mercurial:build` and `pnpm mercurial:verify:deployment`**, then refresh Graft. Preserve the current release if checks fail.
- [ ] **Step 3: Publish through a scanned sanitized-tree commit and verify CI.** Deployment may be grouped with the next qualified extraction change to avoid implying a real-price improvement from provenance alone; record that decision explicitly.
- [ ] **Step 4: Update the status accurately.** Report tested provenance repair separately from still-unqualified real extraction. Keep the larger goal active.
