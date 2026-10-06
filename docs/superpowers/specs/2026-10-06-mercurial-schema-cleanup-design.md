# Mercurial schema cleanup

The owner has erased all production application data, including authentication, and approved this cleanup and production restart without additional design checkpoints. The product should open as an empty workspace after a fresh corporate Google login and accept separately consented Gmail mailboxes.

## Schema

Keep the eight applied migration files byte-for-byte and append one transactional cleanup migration. Remove thirteen obsolete tables: `Page`, `gmail_attachment`, the old `gmail_message`, `establishment_ledger`, `supplier`, `catalog_product`, `physical_stock`, `business_document`, `business_line`, `inventory_close`, `inventory_close_line`, `durable_task` and `alert_event`. Reject unexpected rows in those tables before dropping them; use dependency-ordered drops without CASCADE.

Rename the eleven current `v2_*` tables by removing that prefix, together with their primary keys, indexes, foreign keys, checks, export trigger and trigger function. Preserve all current row identities, object ownership, tenant foreign keys, revision/lease predicates and immutable exports. The final schema has twenty application tables plus `_prisma_migrations`. Keep the `Mercurial*` Prisma model names and map them to the canonical physical names.

Remove unused connection-level legacy sync/cursor/counter columns and unused OAuth-state history settings. `gmail_connection` keeps its credential/identity/ status fields and `historyAfter`, which seeds the current checkpoint. Its `establishmentId` becomes required; existing current checkpoint tenancy must match connection tenancy. An unexpected unbound connection blocks migration.

## Application

Extract the live consent helpers into `lib/gmail/connections.ts`. Saving consent resolves authenticated membership and persists the establishment immediately; reconnecting the same owned mailbox preserves its current checkpoint, message issues and originals. Reject an existing connection belonging to a different establishment. Disconnect checks user and establishment ownership, revokes best-effort, clears credentials locally and retains collected business data. The DELETE response uses the current tenant-scoped progress projection and mutation-origin guard. The collector's existing lease fencing remains intact.

Remove the retired ledger routes, ledger/stock/catalogue/importer/TypeSafe code, unreachable prototype views and their dedicated tests and scripts. Preserve the current Mercurial routes, decimal contracts, extraction, pricing, inventory, durable imports and consent/token/proxy security tests. Preserve current Gmail positional attachment identity.

New originals and original reads use private R2 only. Remove Blob, arbitrary HTTP and local-original compatibility. Keep bounded R2 streams/cancellation and local immutable source-proof receipts for offline qualification, independently of the retired ledger storage. Remove the unused TypeSafe and Blob dependencies. Do not change extraction observation versions, Google API versions, frozen private corpus names or historical migration/spec/evaluation evidence.

## Qualification and release

Use Node 22 and pnpm 11.28.4. Test the migration on disposable PostgreSQL 18, both from an empty database and from eight migrations with retained synthetic auth/membership/connection/current-business data. Verify completed checksums, repeat-deploy no-op, canonical objects, retained row/object identity and ACLs, all tenant/check constraints, and direct SQL export mutation rejection. Verify that nonempty obsolete tables cause a completely rolled-back migration.

Run the entire mandatory database app suite, typecheck, screening worker suite, root checks and the original Linux amd64 Dockerfile/deployment verifier. Add fresh-login/first-access/empty-workspace coverage and real synthetic database consent/reconnect/disconnect ownership tests. Provider and Gmail traffic remain offline/mocked; the owner will connect real mailboxes after release.

Keep Mercurial stopped and deploy/mailbox schedules drained until the exact tested release image is available. Reconfirm empty production and all eight completed migration checksums before `prisma migrate deploy` from the frozen checkout. Deploy the matching immutable digest through the normal pinned-SSH shared-lock helper, then verify canonical HTTPS and authenticated empty product readiness using disposable synthetic operator session material, removing it before handing the product back. Do not create snapshots or touch other apps.

Old images cannot serve the renamed schema. Recovery is forward repair with the matching schema/image; an automatic previous-image fallback is not schema recovery. Record the new minimum compatible release and keep schedules off.
