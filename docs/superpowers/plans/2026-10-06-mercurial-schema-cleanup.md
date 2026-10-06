# Mercurial Schema Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove obsolete Mercurial schema/code and active product-version naming, then restart the clean production product.

**Architecture:** Extract current consent/storage seams before removing old implementations. Append a transactional cleanup migration and switch all current SQL to canonical table names. Qualify and release the schema and immutable application image together.

**Tech Stack:** Node 22, pnpm 11.28.4, Next.js, Prisma 7, PostgreSQL 18, Vitest, Linux amd64 Docker, Neon and private R2.

**Spec:** `docs/superpowers/specs/2026-10-06-mercurial-schema-cleanup-design.md`

## Global Constraints

- Keep the eight applied migration files byte-for-byte.
- The final schema has twenty application tables plus `_prisma_migrations`.
- Use Node 22 and pnpm 11.28.4.
- Do not change extraction observation versions, Google API versions, frozen private corpus names or historical migration/spec/evaluation evidence.
- Provider and Gmail traffic remain offline/mocked; the owner will connect real mailboxes after release.
- Do not create snapshots or touch other apps.
- Old images cannot serve the renamed schema.

## Review Focus

- First login with no membership creates exactly one owner workspace under concurrent access.
- Reconnect of an owned mailbox keeps durable progress and cannot transfer a connection across tenants.
- Revocation failure still clears local credentials; disconnected collection cannot admit new queued work.
- A populated obsolete table blocks migration before any destructive DDL, while current rows survive metadata renames.
- Auth health alone cannot qualify the new schema; business and mailbox reads must work in the matching production image.

### Task 1: Isolate current Gmail consent

**Files:** `apps/mercurial/lib/gmail/{connections,service,public,config,api}.ts`, their tests, `lib/imports/gmail-binding.test.ts`, `lib/mercurial/data.ts`, callback and DELETE routes/tests, Settings.

**Interfaces:** `saveGmailConnection(userId, profile, tokens): Promise<{id:string}>`; `disconnectGmailConnection(context: AccessContext, id, fetcher?): Promise<boolean>`; current `listMercurialGmailConnections(context)` supplies the public projection.

- [ ] Write real-database consent tests asserting immediate membership binding, encrypted credentials, reconnect checkpoint preservation and cross-tenant rejection; rewrite legacy binding fixtures. Run and observe binding failure before implementation.
- [ ] Extract consent helpers, enforce current ownership, switch routes and remove retired sync helpers/tests/config/API collectors. Preserve read-only scope, external mailbox consent and token revocation failure behavior.
- [ ] Run the full app suite against a disposable database with the existing eight migrations, plus typecheck; expect no failures. Commit.

### Task 2: Remove retired business code and storage compatibility

**Files:** retired `app/api/{ledger,export,import,documents}` trees, old views/components, legacy `lib` closure, `lib/private-storage.ts` and tests, new `lib/receipt-storage.ts`, package/lockfile, deployment/logging verifier/proxy tests.

**Interfaces:** Keep `storePrivateOriginal(data, hash, filename, signal?)` and `readPrivateOriginal(locator, signal?, maxBytes?)` with private R2 semantics; `absoluteReceiptPath(relativePath)` supplies confined offline receipt paths.

- [ ] Add tests that absent R2 rejects original writes and non-R2 reads make no fetch; observe failures on old compatibility behavior. Retain stream bounds/cancellation and immutable receipt tests.
- [ ] Delete the audited legacy closure, preserve storage receipts independently, prune unused dependencies and route/logging probes, and trace the current upload route in deployment qualification.
- [ ] Run the full app suite on the existing synthetic database and typecheck; expect no failures. Commit.

### Task 3: Canonical schema and migration qualification

**Files:** `libs/mercurial/database/prisma/schema.prisma`, new `20261006000000_canonical_schema/migration.sql`, current raw SQL/tests, `scripts/mercurial/verify-database.sh`, new `scripts/mercurial/{schema-assertions,upgrade-fixture}.sql`, first-login database tests.

**Interfaces:** Twenty canonical physical tables with existing `Mercurial*` delegates; current SQL uses those canonical names. Migration SQL uses one explicit transaction and guards obsolete rows/unbound connections before drops.

- [ ] Add SQL catalog assertions for exactly twenty app tables, no active `v2` objects, constraints/trigger semantics and immutable export UPDATE/DELETE SQLSTATE 55000. Run against the old migrated DB and observe obsolete/canonical schema failure.
- [ ] Implement guarded drops, all metadata renames, obsolete column removal and required connection tenancy; update schema, parameterized SQL and product-only test labels.
- [ ] Replace fixed-date legacy migration qualification with genuine Prisma fresh/upgrade/checksum/no-op runs on PostgreSQL 18, retained fixture identities/ACLs and rollback-on-unexpected-legacy-data coverage. Add combined fresh corporate login/first-access/empty-workspace coverage.
- [ ] Run `pnpm mercurial:verify:database`, `pnpm mercurial:typecheck`, screening and root checks; expect no failures. Commit.

### Task 4: Qualify and release the matching schema/image

**Files:** both `AGENTS.md`, app README/env sample, operations/runtime/CI documentation, private release evidence and temporary operator scripts.

**Interfaces:** Frozen tested source commit and revision-labelled Linux amd64 image; canonical migrated Neon schema; normal pinned-SSH immutable-digest deployment helper.

- [ ] Update current instructions, historical labels and minimum schema-compatible recovery contract. Run root/workflow checks and build the original Dockerfile in an isolated builder; expect traced native PDF and current auth/route verification to pass.
- [ ] Obtain one fresh whole-branch review, resolve important findings with RED/GREEN tests and a green full suite, and freeze the tested release source.
- [ ] Publish the qualified image, verify registry configuration/platform/revision identity, reconfirm production empty state and exact old migration checksums, then apply committed migration and deploy matching digest under the shared lock.
- [ ] Verify canonical HTTPS, anonymous denial and authenticated empty inventory/documents/mailboxes with removable synthetic operator session material. Remove synthetic rows, confirm the application schema remains empty and other app digests are unchanged; record evidence and leave mailbox schedules off. Commit release evidence and finish.
