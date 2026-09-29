# Mercurial V2 operations

## Data and access

The application keeps Better Auth users, sessions and Google/Gmail connections. V2 business tables start empty and never copy legacy products, extracted lines or prices. Reimport original PDFs to rebuild the mercuriale. Database migrations are additive; apply them with Prisma migrations, never `db push`.

All interactive business access uses an authenticated establishment membership. Jobs also verify membership. Use separate preview and production databases, storage credentials and Gmail consent. The V2 collector maintains its own checkpoint so messages processed by the old application can be revisited.

## Runtime configuration

Use Node 22 and pnpm 10.31.0. The server requires PostgreSQL through `@prisma/adapter-pg`; transaction simulation is not supported. Keep `DATABASE_URL`, `BETTER_AUTH_SECRET`, Google client credentials, Gmail encryption key, R2 credentials and the extraction provider key in server-side secret storage.

Register both exact Google callbacks on the configured HTTPS origin:

- `/api/auth/callback/google` for sign-in;
- `/api/mailboxes/google/callback` for separate Gmail read-only consent.

`BETTER_AUTH_URL` and `BETTER_AUTH_TRUSTED_ORIGINS` must match that origin. The default sign-in domain remains `lepetitsaintthomas.com`. Preserve `GMAIL_TOKEN_ENCRYPTION_KEY` when retaining existing connections. A fresh isolated preview with no copied connections can use its own key.

New originals require private R2 storage. Existing legacy locators remain readable through the compatibility reader. Do not configure a public bucket or expose object locators in client responses. A missing storage or provider credential is an operational failure, not permission to discard a PDF or silently advance a Gmail cursor.

The Personal Cloudflare account has separate EU-jurisdiction buckets: `mercurial-preview` and `mercurial-production`. Both were created with Wrangler, with public development URLs disabled and no custom domains. Preview now contains collected private originals. EU buckets require an explicit `R2_ENDPOINT=https://<ACCOUNT_ID>.eu.r2.cloudflarestorage.com`. Use separate Object Read & Write S3 credentials restricted to each bucket; Wrangler's account login is not an application S3 credential.

The extraction adapter uses `deepseek-v4.1-flash`, thinking disabled, through OpenCode Go and identifies itself honestly. The authorized temporary test key is stored in ignored private files and the isolated Vercel Preview environment for qualification. Configure a separate durable server key and confirm that the provider permits this application workload before production activation. Access/quota refusals suspend work instead of cycling through credentials or retrying indefinitely.

Unit admission checks the printed quantity, its own unit evidence and every conversion factor. Metric sizes cannot be dropped merely because a count pack is available. An empty container's capacity or an object's dimension is recorded separately in `nonContentMeasurements`, with its printed value, raw unit and source quote. This observation never supplies purchased quantity. If the source does not establish its role, the normalized price remains incomplete. These evidence checks make the interpretation auditable; the invoice replay still measures whether the model transcribes and interprets the source correctly.

## Verification

Run these commands from the repository root with Node 22 on `PATH`:

```sh
pnpm install --frozen-lockfile
pnpm --filter @repo/database build
pnpm typecheck
pnpm test:v2:database
pnpm build
pnpm verify:deployment
```

`pnpm test:v2:database` creates disposable PostgreSQL databases, runs the full suite, and checks fresh migrations, populated legacy migration preservation, rollback, tenancy, revision races and immutable exports. `pnpm test:database` also runs the full suite and requires an explicitly supplied `V2_TEST_DATABASE_URL`; it fails when that variable is absent. The ordinary `pnpm test` command skips these real database tests. CI provisions PostgreSQL and runs the complete database-enabled suite.

The build needs valid configuration values, as shown by the CI job. CI uses synthetic credentials and cannot verify Google, R2 or provider access. The deployment verifier renders both a synthetic scan and visible text glyphs using only files traced into the build, preserving their repository-relative layout. A correctly sized but blank PNG does not pass. The PDF worker resolves bundled standard-font and cMap directories explicitly and reuses the configured PDF proxy for rendering, without relying on system fonts. Flattening packages can hide missing native canvas bindings. The JS canvas package and its direct optional platform bindings are pinned together; the qualified platforms are macOS ARM64 and Vercel Linux x64 GNU. Repeat the packaging check in the actual Vercel Linux build and call the deployed renderer function as an authenticated member.

Private corpus references and replay outputs never enter Git. Preserve the original failed benchmark and frozen references. After the user clarified buyer eligibility, a new 30-PDF holdout was frozen and measured before its source audit or prompt changes. That first measurement failed acceptance and remains unchanged. Audited corrections and an additional excluded document now form a separately frozen 31-PDF informed regression set; it is not a fresh holdout. The original 39-line/117-value transcription target remains independent of buyer admission. Measure missing lines, printed values, conversions, accepted prices and abstentions independently. See `docs/mercurial-v2-evaluation.md` for provenance and commands.

## Deployment and recovery

Keep `/api/cron/mailboxes` at `0 3 * * *` (03:00 UTC). Set `CRON_SECRET`; if `GMAIL_CRON_SECRET` is also configured it must match. Initial twelve-month history and local MBOX archives are drained with `apps/app/scripts/import-v2.ts` as documented in `README.md`. Ordinary requests process bounded batches. After restoring credentials, explicitly resume suspended Gmail messages through manual sync or the CLI flag; the cron does not silently release suspensions.

Gmail sync also drains durable extraction tasks after collection, including when collection fails. Cron, manual sync and the Gmail callback can therefore start AI work. Upload and document retry schedule an establishment-wide extraction batch too. A task limit on one operator invocation does not limit concurrent requests. During a controlled qualification batch, avoid invoking those other paths and inspect unexpected attempt changes; read-only document listing does not drain the queue.

An AI provider access or quota refusal stops the extraction batch. Further batches for that establishment leave the remaining PDFs queued while a suspended extraction task exists; Gmail and archive collection can continue. The CLI exits with a visible suspension instead of draining the queue through a known denial. After restoring provider access, use the suspended document's explicit retry action in Documents, then resume the drain. Requests already in flight may finish; no original or completed result is discarded.

Documents exposes task state, attempts, permanent errors, duplicate/conflict dispositions, archive issues and Gmail attachment issues. Settings exposes collection status and last successful synchronization. Mercuriale and inventory expose missing prices/counts. Monitor these alongside queue backlog and cron results; a successful HTTP response alone is not proof that every PDF was extracted. API responses include `X-Request-Id`; error responses include the same support reference. Operator logs retain only allowlisted metadata and opaque references.

Before cutover, record each acceptance gate against the exact deployment and corpus revision. Preview has exercised real Google sign-in, separate Gmail read-only consent, completed Gmail and archive collection, private original retrieval after redeployment, synthetic text and scan price admission, and synthetic inventory editing/export. Still verify rejection of unauthorized accounts, Gmail arrival during catch-up and interrupted replay in the deployed environment, real-invoice price acceptance, frozen inventory prices with newly imported documents, and an immutable historical XLSX from David's own inventory. Final business acceptance is **not complete**.

The 29 September 2026 checkpoint at `c171a61` passes the original 39-row/117-value target and its six original exclusions. Its 31-document informed regression finds 77/77 rows with zero extraction failures, incorrect admitted prices or excluded purchase admissions. It recovers only 2/40 expected prices, with 75 row abstentions; 37 reference rows have no expected price. The expanded initial classification gate still fails. Thus the holdout safety/recall thresholds pass, while broad price usefulness and final business acceptance remain unresolved. Both saved reports and their source/configuration hashes were independently checked. The actual c171 Preview renderer passes text and bitmap diagnostics, but its synthetic purchase/export replay stopped at an incorrectly withheld buyer-role decision; that deployment is not a completed end-to-end acceptance run.

For application rollback, redeploy the recorded V1 application revision against the same database without deleting V2 tables or originals. Preserve the old application configuration, including its provider requirements, separately. Pause V2 collection during the rollback window so operators know which pipeline is active. Restore tests belong on a separate database branch and private storage namespace; verify object hashes and saved export values before considering recovery proven.

An isolated Preview recovery exercise on 29 September 2026 passed: a read-only PostgreSQL 18 snapshot restored into a new disposable local PostgreSQL 18 instance with matching counts for all 34 public tables, 340 column definitions, eight migration records and the saved synthetic export payload hash. A known synthetic R2 original was copied to a unique private restore prefix, read back with the same hash, then only that new copy was deleted. The source object and Preview database were untouched. This verifies backup restoration; it does not claim an executed V1 application rollback or a production recovery.

## Isolated qualification environment

The development qualification uses Neon branch `br-misty-wind-b100tfdf` (`mercurial-v2-preview`), created from schema only, with expiry on 15 October 2026. All eight migrations were applied there. Earlier real adapter/import assertions and synthetic inventory checks passed against that branch; it now also contains a real preview account, Gmail connection and collected private documents. Treat this branch and its R2 bucket as sensitive and keep them separate from production. At integration revision `035f9c5`, the full local PostgreSQL qualification passed 1,114 tests with zero skips, including fresh and populated legacy migration paths. Typecheck, the optimized build and deployment verification also passed. These checks do not establish real-invoice accuracy.

The separate Vercel project `mercurial-v2-preview` uses `apps/app`, Node 22 and a build command that also runs the deployment verifier. The deployed scan diagnostic passed on Node 22.23.2 (HTTP 200, one PNG-rendered page). The diagnostic is available only when `VERCEL_ENV=preview` and `MERCURIAL_VERIFY_RUNTIME=1`, accepts no input and makes no AI call; leave its flag off outside qualification. Revision `035f9c5` is deployed as READY Preview deployment `dpl_BbtZNnSkJXGQq11KcAjhUpX4Q6uX` at stable `https://mercurial-v2-preview.vercel.app`; no Production deployment occurred. A fresh native-text PDF and a two-invoice scanned PDF completed through its real queue/provider/storage path with all seven synthetic normalized prices correct. Retrieval returned byte-identical private originals and unauthenticated access returned 401.

Preview secrets and local connection files are ignored by Git. The user-supplied Google web client is configured in Vercel Preview, with both callbacks registered at `https://mercurial-v2-preview.vercel.app`. The user completed real Google sign-in and separate Gmail read-only consent. A connection initially saved without an establishment owner was repaired by the deployed owner-binding fix; Settings now shows the owned connection. The R2 Preview bucket and EU endpoint use scoped S3 credentials. Original retrieval after the owner-binding redeployment returned byte-identical private PDFs, while an unauthenticated request returned 401. Production Google credentials, a durable provider key and provider permission for this application workload remain pending. Environment updates take effect on the next deployment.

Gmail initial history and attachment collection completed on Preview; three invalid PDF attachments remain visible as permanent failures. All three local archive checkpoints also completed without archive issues. Originals and extraction tasks were persisted before price work. Real-document extraction remains deliberately queued until the failed acceptance cases are repaired, independently reviewed and remeasured. Inspect live queue/error status in Documents and Settings rather than treating collection as completed analysis. At this qualification, no collected real document has been accepted as an inventory price.

The complete 31-PDF informed replay at `035f9c5` found 76 of 77 expected rows, but admitted no prices and had one extraction failure. The buyer-support parser rejected all successfully extracted expected purchases. This fails practical acceptance despite admitting no incorrect price or excluded document. Preserve that report and repair source-supported false negatives before repeating qualification; do not weaken the user-confirmed personal-buyer exclusions or erase unresolved financial findings.

Browser qualification of the synthetic inventory covered blocked incomplete export, null versus zero, French decimal entry, autosave, a real two-tab revision conflict, and recovery after a network failure without losing the draft. A downloaded XLSX contained the expected cent-rounded line values and total. After later edits, downloading that historical export still returned its original values. At tablet width, horizontal scrolling remained inside the table after fixing an accessibility label's containing block. Documents and Settings expose task status and Gmail connection status. These checks do not substitute for David's inventory and full extraction acceptance.

Production activation and David's acceptance are separate from automated checks. Cutover requires an independently reviewed replay that meets every threshold in `docs/mercurial-v2-evaluation.md`, completion of the relevant preview Gmail/attachment and restore checks, a durable provider credential authorized for application traffic, and David's own complete inventory/export acceptance. Record the accepted application revision, corpus report, export sample, migration state, backup/restore point and rollback revision before enabling Production collection. Preserve the first failed and all later versioned private reports.
