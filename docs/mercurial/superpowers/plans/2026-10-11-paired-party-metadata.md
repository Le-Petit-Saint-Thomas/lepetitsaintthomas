# Paired invoice metadata validation implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admit supported purchase invoices whose complete visual review separates source-bound registration and control fields from the issuer and billing blocks.

**Architecture:** Retain the existing complete paired-header qualification. A small source reader accounts for repeated exporter registrations and joined control fields only on their original, qualified page. Check every native registration even when the visual response omits it. Registry metadata cannot establish the issuer; full issuer and whole buyer proof still pass independently. Stored observations remain unchanged.

**Tech Stack:** TypeScript, Zod, Vitest, Node 22, pnpm 11.28.4, PostgreSQL 18.

**Spec:** `apps/mercurial/AGENTS.md`, `docs/mercurial/mercurial-operations.md`, and the owner's 11 October instruction to fix validation before resetting production.

## Global Constraints

- Every inference stage remains `codex-subscription`, `gpt-6.1-sol`, `max`.
- Keep all eleven applied migrations byte-for-byte.
- Keep source/frame ownership, complete buyer fields, issuer legal conflicts, financial evidence, quantities, conversions and reconciliation guards.
- Never rewrite extraction JSON, reset attempts or remove holds to obtain prices.
- Real invoices, source text, expected prices, receipts and recovery material stay in private ignored storage; committed tests use synthetic data.
- Do not erase production while this repair is being qualified. Retain authentication, original files, mailbox checkpoints and unrelated application data.

## Review Focus

- A matching export identifier on another page must not establish this panel's source.
- A correctly labelled field with an altered value or appended recipient must remain held.
- Registry panels alone cannot prove the issuer, regardless of the model's role selection.
- Repeated fields, missing native headers and mismatched page/reference/date controls must not be accepted.
- Successful party validation must not rescue unsupported financial evidence or opaque provider issues.

### Task 1: Account for complete paired metadata

**Files:**
- Create `apps/mercurial/lib/extraction/paired-party-metadata.ts`.
- Modify `apps/mercurial/lib/extraction/visual-billing.ts`.
- Test `apps/mercurial/lib/extraction/paired-party-header.test.ts`.
- Update the durable layout notes in `apps/mercurial/AGENTS.md`.

**Interfaces:**
- Consume `nativeJoinedInvoiceHeader(text, number, date)` and the already-qualified paired issuer rows.
- Produce `pairedPartyMetadata(panel, invoice, issuerRows): "export_registry" | "frame" | null`.
- Require `pairedPartyRegistrationsAgree(invoice, issuerRows)` independently of visual panel selection.
- Export registry panels are accounted metadata, never substitutes for selected issuer name/address/legal evidence.

- [x] Write synthetic positive tests for source-bound customer/carrier/payment panels and exporter panels, including repeated pages and persistence round trips; assert unchanged observations and an independently calculated usable price.
- [x] Add negative cases for changed/extra/duplicate fields, wrong pages, absent or conflicting native headers, mismatched registrations, registry-only issuer selection and preserved financial uncertainty.
- [x] Run the focused tests and retain the expected behavioral failures before editing production code.
- [x] Implement only the complete source-bound readers, visual panel classification and independent native completeness veto.
- [x] Run focused tests, the full real PostgreSQL qualification, typechecks, production build and artifact verification. Review the entire diff and preserve migration checksums.
- [x] Commit the qualified repair and its tests.

### Task 2: Qualify production before any reset

**Files:** Operations documentation and private release evidence.

**Interfaces:** Consume Task 1's exact tested source/image and the existing guarded deployment and reassessment paths.

- [x] Review the complete candidate, fix material findings and rerun affected checks.
- [x] Prepare fresh compatible encrypted recovery with deployment/import locks and stopped Mercurial writers; preserve unrelated services and original first failure evidence.
- [x] Deploy the exact qualified image using the existing release procedure.
- [x] Use ordinary authenticated reassessment for the preserved real invoice. Check independently calculated prices, unchanged source observations, owner UI and private original hash. Verify negative controls.
- [x] Run the available fresh different purchase through the normal worker and preserve its first result. Both financial passes matched four products and all 15 printed numeric checks; its second visual review timed out at the existing deadline. Full extraction/persistence qualification failed for this case; it remains queued with one consumed attempt and no new invoice or price.
- [x] Record exact scope and remaining failures. The bounded paired-layout repair is deployed and verified; the scheduler remains off, normal service qualification and historical rebuilding remain outstanding, and production has not been erased.
