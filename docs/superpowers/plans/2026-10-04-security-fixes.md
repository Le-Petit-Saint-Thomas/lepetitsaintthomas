# Security Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Fix the five security findings selected by the user while preserving legitimate monitoring, booking, login, export, and gift-card workflows.

**Architecture:** Keep the current runtime and application boundaries. Treat container output as untrusted input, bind OAuth callbacks to the initiating session, serialize spreadsheet cells safely, and bound public email side effects before executing handlers. Choose the gift-card authorization contract only after inspecting the live Make.com scenario.

**Tech Stack:** Bash/Python, Docker, Express/Passport, TypeScript 4.8, Prisma, Vitest, pnpm/Nx.

**Spec:** User's five requested fixes; supporting source analysis is in `/Users/maximebourmaud/.codex/visualizations/2026/10/04/01a10802-6f7a-7b43-ba73-67f9f88b13c1/security-review/review.md`.

## Global Constraints

- Work in the existing isolated worktree; do not deploy, apply infrastructure, push, or send real customer emails as part of local implementation.
- Preserve TypeScript 4.8 compatibility and existing dependency/toolchain pins.
- Use failing behavior regressions before implementation; test external boundaries with local controlled fixtures.
- Do not change privileged entrypoints, monitoring MFA ownership, shared deployment locks, or backup/publication gates.
- Preserve the live PayPal → Make → gift-card PDF/email contract; inspect it before changing gift-card authorization.
- Exclude dependency advisory/CI work and unselected review findings.

## Review Focus

- Source/destination symlinks, special files, oversized or malformed container output must never write outside private host staging.
- OAuth state must reject absent, mismatched, cross-session and replayed callbacks before token exchange.
- Spreadsheet metacharacters after whitespace/control characters, quotes, commas and line breaks must stay safe single cells.
- Email limits must survive concurrent requests, normalize recipient case, reject forged client IP headers and bound memory without disabling legitimate first submissions.
- Make's live HTTP module, payment payload, returned voucher code and generated PDF/email must remain compatible.

### Task 1: Monitoring container output boundary

**Files:** Modify `deploy/monitoring/scripts/reconcile.sh`; create a focused safe-import helper under the same directory if needed; add `deploy/monitoring/scripts/import-managed.linux.test.mjs`; update payload allowlists/tests only when required.

**Interfaces:** Consume the existing managed manifest emitted by `configure.mjs`. Produce a validated regular host `state/managed.json` via atomic replacement, mode `0600`, without following source or destination symlinks.

- [x] Write and run failing regressions against the real host import for a container-source symlink, existing destination symlink, special file, malformed/oversized manifest, and successful ordinary manifest.
- [x] Receive container output only into a unique root-private staging directory; validate bounded regular content and the current manifest schema; atomically replace the destination without opening it through a symlink. Keep all existing reconciliation gates.
- [x] Run the focused regressions and `pnpm --filter @lpst/infra test:monitoring`; record RED/GREEN evidence, self-review, and commit only this task's files.

### Task 2: OAuth login CSRF

**Files:** Modify `apps/backend/src/infrastructure/auth/passport.ts`; add `apps/backend/src/presentation/http/routes/auth.test.ts` and local fixture helpers if necessary.

**Interfaces:** Enable Passport's session-backed OAuth state. Keep `/auth/google`, callback redirects, domain checks and authenticated UI response formats unchanged.

- [x] Write real HTTP/Passport regressions: initiation sends random state and pre-login session cookie; valid same-session callback authenticates; missing, mismatched, cross-session and replayed state leave the caller unauthenticated and never exchange a token.
- [x] Watch the missing-state regression fail, then enable `state: true` in the Google strategy and fix any route/session integration needed by those tests.
- [x] Run focused auth regressions, the full backend suite, build and lint; record evidence, self-review, and commit only this task's files.

### Task 3: CSV formula injection

**Files:** Modify `apps/backend/src/application/booking/queryHandlers/exportBookingEmails.ts`; create a focused CSV helper if useful; add `apps/backend/src/application/booking/queryHandlers/export-booking-emails.test.ts`.

**Interfaces:** Keep `email,firstName,lastName` and the authenticated CSV download contract. Quote CSV fields and escape doubled quotes; prefix spreadsheet formula-triggering cells with an apostrophe, including full-width formula characters and triggers after leading whitespace/control characters.

- [x] Write failing export regressions with harmless names, `=1+1`, `+`, `-`, `@`, their full-width variants, leading whitespace/control characters, commas, double quotes and embedded CR/LF. Assert literal cell contents and row boundaries independently of the production serializer.
- [x] Serialize all columns as safe CSV cells without deleting commas or line breaks; neutralize spreadsheet formulas.
- [x] Run focused regressions, the full backend suite, build and lint; record evidence, self-review, and commit only this task's files.

### Task 4: Public email abuse

**Files:** Add `apps/backend/src/presentation/http/middlewares/publicEmailLimit.ts` (follow actual middleware directory convention); wire it into the app/routes for POST contact, booking and newsletter subscription; add `apps/backend/src/presentation/http/middlewares/public-email-limit.test.ts`; document single-instance behavior and thresholds in the backend README.

**Interfaces:** One limiter instance per app. Shared quotas across the three public routes: 10 accepted submissions per IP per 15 minutes, 100 per IP per 24 hours, 3 per normalized recipient per hour, 10 per recipient per 24 hours, and 200 accepted submissions globally per hour. Return `429` with `Retry-After` before command side effects. Bound distinct active key storage to 10,000 entries and fail closed when full; expire stale keys. Derive IP from the trusted Express proxy configuration, never directly from client headers. Suppress identical repeat submissions in the same 15-minute interval.

- [x] Add failing real HTTP regressions for legitimate first submissions, route-shared IP/recipient/global quotas, concurrency, email case normalization, forged forwarding headers, identical retries, expiration, capacity and no mail/database side effects after rejection.
- [x] Implement bounded in-process quotas and duplicate suppression before the three public handlers, using an injectable clock for deterministic tests. Scope them to public submission routes and preserve service-hour validation.
- [x] Run focused regressions, the full backend suite, build and lint; record evidence, self-review, and commit only this task's files.

### Task 5: Gift-card authorization and Make compatibility

**Files:** Expected scope is `apps/backend/src/presentation/http/routes/giftCard.ts`, relevant command validation/tests, and the Make integration documentation/blueprint only if the live flow needs it.

**Interfaces:** Verified live scenario 3762815 module 16 POSTs JSON `firstName`, `lastName`, and `paymentDate` to `/gift-card`, parses201 `{giftId}`, and maps that ID into modules14/7/8 (spreadsheet/document/email). Its `paymentDate` currently contains the entire PayPal IPN JSON string, not just the date: accept a bounded JSON object with string `payment_date` as well as the plain PayPal date. Require `GIFT_CARD_API_KEY` (32 random bytes encoded as64 lowercase hex characters) via `Authorization: Bearer <token>`; invalid/unset config returns503, absent/invalid auth returns401 before side effects. Compare credentials in constant time. Do not allow cookie/query/body/origin authentication. Preserve the201 `{giftId}` contract and Latin-1 name decoding. Configure Make with its protected API-key keychain (Authorization header) and turn off redirects on module16; credential entry/live rollout remains an operational handoff after local work is ready.

- [x] Inspect the live scenario's modules, HTTP request authentication, payment fields, filters and successful execution history; record a redacted integration contract and update this task with the verified authorization interface. Current exported source and inspection notes are in the task workspace/artifact folder.
- [x] Add failing regressions for anonymous and invalid-auth writes (including malformed JSON rejected before body parsing and every handler-accepted path alias/case), valid integration writes, malformed input and integration-compatible gift-code output.
- [x] Implement the smallest verified authorization/validation change; prepare any required Make configuration changes concretely before requesting final operational approval.
- [x] Run local end-to-end fulfillment fixtures using the actual verified mappings, and inspect Make execution/PDF/email evidence. A new real payment or email requires explicit authorization; do not claim it was exercised if only historical/local evidence is available.
- [x] Run backend build/lint/full tests, self-review, commit only this task's files, then run an independent whole-change review and resolve important findings.

## Local verification and operational boundary

Backend: 244 tests across 13 suites, build and lint pass. Gift-card tests also pass under America/Los_Angeles (51 cases). Monitoring: focused import 11/11, real pinned-container copy 2/2, Linux monitoring 19/19 and infra build pass. The full infra run passed 47 TS/mock and 79 Hetzner tests, then failed the unchanged killed-client Kuma protocol-timeout test. The same focused test fails on archived pre-fix `9abfe25` source, confirming the local baseline limitation.

Independent task reviews approved all five local fixes after correcting the public route-alias bypass. The final whole-change review found one rollout documentation gap: merging to main starts backend deployment. The explicit pre-merge credential gate was added in `fc5217c` and its scoped review approved the fix with no remaining Critical/Important findings. Local implementation and review are complete; the operational work below remains pending.

Email quotas use rolling windows and reserve on admission, including a later validation/transport failure: side effects may already have happened, so rolling back could allow repeat mail. A failed legitimate attempt consumes quota and can temporarily limit retries. Rejected attempts consume no quota.

Read-only Make inspection verified the live nine-module pipeline and today's successful execution through API201, Sheets, Docs, PDF and Gmail. Its actual generated document/PDF has the matching voucher code and expiry. This is historical pre-change evidence; local auth and mapping fixtures do not establish a new post-change live execution. The protected Make keychain/backend env pair and redirect setting must be completed and privately verified **before merging into `main`**, which automatically triggers backend deployment after CI. CI and `/health` do not verify Make readiness. Deployment and an approved controlled run then remain operator work under `docs/operations/gift-card-make.md`. No production state was changed.
