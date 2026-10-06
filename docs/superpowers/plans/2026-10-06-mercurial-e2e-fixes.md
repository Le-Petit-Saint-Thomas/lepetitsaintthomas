# Mercurial E2E corrections implementation plan

> **For agentic workers:** Use Superpowers systematic debugging, test-driven development, parallel investigation of independent domains, and final code review. Steps use checkbox syntax.

**Goal:** Correct stale inventory export markers and qualify price admission for complete purchase invoices with an interleaved customer header and matching continuation pages.

**Architecture:** Keep Clef as the private screening stage and the selected financial provider as the line extractor. Extend the existing source-backed visual billing checks; never erase stored issues or bypass requested inspections. Reconcile export rejection markers with acknowledged line changes in the inventory controller.

**Tech stack:** Node 22, root-pinned pnpm, Next/React, Zod, Vitest, disposable PostgreSQL.

**Evidence:** The retained 2026-10-06 E2E report in the migration chat identifies the stale export markers and a two-page invoice held after complete numeric extraction. Private corpus and model observations remain in ignored `.local` directories.

## Constraints and review focus

- Preserve existing data, original PDFs, local users, memberships and immutable exports.
- Keep decimal, blank/zero stock, tenant, source ownership and conflict rules.
- Clef confidence is screening metadata; it cannot supply price or billing proof.
- Every native continuation must belong to the same invoice; omissions, competing identities, unknown rows and mismatching page counters remain holds.
- Historical model issues and requested inspections remain blocking. A fresh provider observation must qualify independently.
- Rejected export markers clear after acknowledged corrections satisfy the shared workbook checks; total-level corrections clear affected siblings together. Failed saves, pending drafts and unrelated edits retain blockers, and older export responses cannot replace newer feedback.
- Do not drain the tenant backlog or wipe data. Scheduling activation depends on successful bounded qualification.

## Task 1: Inventory rejection markers

Files: `apps/mercurial/lib/ui/inventory-controller.ts`, `export-inventory.ts`, their tests, `lib/inventory/export-validation.ts`, `lib/decimal-contract.ts`, `app/tracker.tsx`, `app/views/inventory-view.tsx`.

- [x] Write regressions for rejection, partial corrections, save failure/conflict and untouched server blockers.
- [x] Run the focused regressions and observe the stale-marker failure.
- [x] Move marker ownership to the controller and reconcile against acknowledged field changes.
- [x] Run controller, export and rendered inventory regressions.
- [x] Fix independently reproduced numeric/aggregate precision and overlapping export-response regressions using the shared workbook assessment.

## Task 2: Complete invoice continuation support

Files: `apps/mercurial/lib/extraction/visual-billing.ts`, its tests, `visual-party-provider.ts`, `provider.ts`, `index.ts` and their tests, `visual-billing-admission.test.ts`.

- [x] Add synthetic source-backed two-page customer-table admission and adversarial regressions; observe the valid case fail.
- [x] Validate all exclusive native pages, continuation frames/tables/counters, subtotal rows and complete native remainder using existing checks.
- [x] Account for whole neutral settlement terms without granting party authority.
- [x] Clarify provider instructions for ordinary unlabelled customer blocks and separately corroborated logos, retaining unresolved issues.
- [x] Verify positive prices, wrong-buyer/foreign-page/unknown-row holds and serialization behavior.
- [x] Keep wrapped fields page-local and compare exact subtotals; add separately observed header-cell and own-page continuation-frame regressions.
- [x] Reproduce fresh visual serialization gaps and bind complete joined invoice cells, legal-footer counters and customer label/value metadata to their own validated native page. Unknown tails, foreign values and incorrect counters remain holds.
- [x] Clarify complete literal quantity/package quotes after the private fresh run exposed shortened evidence; retain all existing unit/conversion holds.
- [x] Reproduce optional financial recovery exhausting the shared deadline, then preserve only complete first observations with allowlisted local findings while requiring normal bound party inspection. Global doubts, repairs, V3, provider failures and cancellation retain failure; late replies cannot merge. Completed imports retain visible holds and do not gain an automatic observation retry.
- [x] Recheck the original private invoice through a bounded fresh extraction; retain the first measurement and do not mutate its historical evidence.

## Task 3: Integration and verification

Files: operational notes and `apps/mercurial/AGENTS.md` only if durable knowledge changes.

- [x] Trace Gmail/upload through Clef, financial provider, assessment and persisted prices; inspect configured provider names without exposing secrets.
- [x] Run Clef Worker tests, the entire Mercurial suite with disposable PostgreSQL, typecheck and standalone build/deployment verification.
- [x] Independently review the combined diff and fix actionable findings.
- [x] Record what is qualified, whether the fix is deployed, and the actual scheduling state.

## Bounded external qualification

The final fresh source-worker run used the configured live Clef screening endpoint and direct DeepSeek Flash (`high`, visual party review). Financial extraction, bound visual inspection and financial recovery all completed. The original PDF hash and 14 product references matched the retained private fixture; all 45 numeric checks matched. Reassessment of the unchanged observation admits the buyer with matched reconciliation and nine eligible prices; five rows retain unit/package holds. The observation JSON and original capture bytes were independently verified unchanged. No database writes, production deployment or mailbox drain occurred. GitHub's deploy workflow remains manually disabled and its scheduling variable unset.

## Final verification

- `pnpm mercurial:verify:database`: 157 files, 4,026 tests; fresh migrations and populated legacy users/sessions/Gmail/ledger preserved.
- Mercurial typecheck and root `pnpm check` passed; Clef Worker suite passed all 29 tests.
- Original Dockerfile built successfully for Linux amd64 using an isolated temporary builder. Its production runtime verifier checked sign-in, 17 authenticated boundaries, five route traces and isolated native PDF extraction/PNG/JPEG rendering under Node 22.23.3.
- Independent reviews covered export acknowledgment/races/shared workbook precision, recovery deadline/failure boundaries, source ownership and complete billing metadata. All actionable findings were corrected; final review found none.
