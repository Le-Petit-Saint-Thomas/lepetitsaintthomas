# Daily Mercurial Codex Imports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Collect the owner's two selected Gmail mailboxes daily through Codex, extract complete PDFs with Sol Max through the subscription, and publish validated observations into Mercurial's existing database and interface.

**Architecture:** A trusted Mercurial worker owns originals, tenant checks and database transactions. An isolated Codex runner provides Gmail tool events and schema-constrained inference through a local Unix socket. Existing imports and assessment retain authority; a single Pulumi-owned timer schedules the worker.

**Tech Stack:** Node 22.23.3, pnpm 11.28.4, TypeScript, Prisma/PostgreSQL, private R2, Codex CLI 0.160.0, Python 3, Docker Compose, systemd and Pulumi Command 1.2.1. Root/infra checks use Node 24.

**Spec:** [Approved design](../specs/2026-10-10-mercurial-codex-daily-design.md). The owner approved it on 2026-10-10 provided all live AI work uses Codex subscription workers. Read the spec and `apps/mercurial/AGENTS.md` before execution.

## Global Constraints

- The active workflow uses `codex-subscription`, `gpt-6.1-sol`, and `max`; no live Clef, DeepSeek, OpenCode or direct OpenAI API calls or fallback.
- Codex inference has a 900-second full-document ceiling and a 480-second per-inference ceiling; its lease includes 60 further seconds for assessment/persistence. Other providers retain current bounds.
- The daily job runs at `03:00 UTC`, lasts at most two hours, downloads at most fifty new PDFs and makes at most six extraction attempts. Codex mode has no five-minute repeating timer.
- Only the two verified owner-selected Gmail links and four read tools are authorized. No shell tools, subagents, web search or other plugins inside runtime Codex sessions; inference sessions also disable Gmail.
- New originals require private R2; all observations use the existing tenant-scoped import/assessment transactions. Decimal observations remain strings; no inferred missing units, direct invoice-row writes or weaker admission.
- Preserve all nine applied migration files byte-for-byte. Add two tables; keep app OAuth tables and immutable inventory/export behavior. Real sources, references, captures and secrets remain ignored and private.
- Reuse the verified server login while quiescent, on the same machine. Codex sees no Neon/R2/Docker/deployment credentials. Scheduling stays disabled until installed-service and UI qualification pass.

## Review Focus

- A reconnect selects another Google identity or an injected email requests a different tool/account: verify actual events and fail before downloading or committing; Tasks 2 and 5.
- A old-dated message arrives later, pagination expires, or discovery exceeds a daily bound: overlap/re-enumerate and resume a frozen window without claiming complete coverage; Tasks 4 and 5.
- A crash occurs after R2 upload but before message acknowledgment, or duplicate attachments repeat: retry idempotently without duplicate business rows or advancing uncommitted work; Tasks 4 and 5.
- Subscription authorization/quota fails after partial progress: preserve committed originals, suspend visibly, and make zero alternate-provider requests; Tasks 2, 3 and 5.
- The owner disconnects/removes access during a live lease, or deployment replaces worker artifacts: fence all subsequent source/business commits and drain before rollout; Tasks 4, 6 and 8.

## File boundaries and shared interfaces

`apps/mercurial/lib/codex/` owns the bridge contract/client, observed Gmail event parsing, verified source downloading and mailbox bindings. `apps/mercurial/lib/imports/codex/` owns durable collection, checkpoints and the daily controller. Existing `lib/extraction/` modules own source semantics and stage-specific prompts/validation; they call one new Codex adapter. `services/mercurial/codex-runner/` owns the isolated CLI process lifecycle. `deploy/hetzner/` owns privileged installation/units; `infra/src/` reconciles reviewed artifacts.

Define these names in Task 2 and import them unchanged later:

```ts
type CodexStage =
  | 'financial'
  | 'financial-recovery'
  | 'role'
  | 'native-party'
  | 'native-party-atom'
  | 'visual-party';
type CodexInferenceRequest = {
  stage: CodexStage;
  documentId: string;
  sourceHash: string;
  system: string;
  content: readonly ProviderPart[];
  schema: Readonly<Record<string, unknown>>;
  deadline: number;
  maxResultBytes: number;
};
type CodexInferenceClient = (
  request: CodexInferenceRequest,
  signal?: AbortSignal
) => Promise<unknown>;
type CodexMailboxBinding = {
  mailboxId: string;
  establishmentId: string;
  ownerUserId: string;
  googleAccountId: string;
  emailAddress: string;
  linkId: string;
};
type CodexGmailOperation =
  | { kind: 'profile' }
  | { kind: 'search'; query: string; pageToken?: string }
  | { kind: 'message'; messageId: string }
  | { kind: 'attachment'; messageId: string; attachmentId: string };
type CodexToolEvent = {
  tool: string;
  arguments: Record<string, unknown>;
  result: unknown;
};
type CodexGmailClient = (
  binding: CodexMailboxBinding,
  operation: CodexGmailOperation,
  onEvent: (event: CodexToolEvent) => Promise<void>,
  signal?: AbortSignal
) => Promise<void>;
```

The application client writes a bounded immutable job manifest/inputs in the mounted bridge directory, sends only its opaque job ID/hash over the socket, and consumes authenticated runner events. Model text is not a tool-event source. Runner results are parsed locally against the application's existing Zod contracts.

### Task 1: Codex profile, authority and timing contracts

**Files:** Modify `lib/contracts.ts`, `lib/extraction/model-profile.ts`, `lib/extraction/provider-protocol.ts`, `lib/extraction/timeouts.ts`, `lib/extraction/provider-attempt-capture.ts` under `apps/mercurial/`; extend their colocated tests. Create `lib/extraction/codex-profile.test.ts`.

**Interfaces:** Produce `resolveModelProfile()` support for the new fixed profile and `extractionTimeoutMs(profile: ModelProfile): number`, `inferenceTimeoutMs(profile: ModelProfile, legacyLimit: number): number`. Keep existing profile fields usable for diagnostics; API envelope/request helpers explicitly reject the Codex protocol.

- [ ] Write `codex_profile_is_fixed_without_api_credentials`, `api_transports_reject_codex_before_dispatch`, and `codex_does_not_grant_v3_authority`. Assert Sol/Max, `900_000`, `480_000`, unchanged legacy deadlines, invalid explicit models/efforts rejected, and no provider key access. Retain legacy default/provenance behavior.
- [ ] Run `pnpm --filter @lpst/mercurial test -- lib/extraction/codex-profile.test.ts lib/extraction/model-profile.test.ts lib/extraction/model-provenance.test.ts`; confirm the new cases fail before implementation.
- [ ] Add `gpt-6.1-sol` to observed-model contracts and a distinct CLI protocol/profile. Keep Go's permitted models explicit so adding an enum value cannot create a Go Sol route. Extend safe private diagnostics for CLI completion/usage; never fabricate an HTTP status or billing amount. Do not broaden `source-proof-receipts.ts`'s qualified V3 schema/capability.
- [ ] Re-run the focused suite and `pnpm mercurial:typecheck`; require all existing profiles and source-context tests to pass. Commit `feat: define Codex subscription extraction profile`.

### Task 2: Isolated runner and verified bridge

**Files:** Create `apps/mercurial/lib/codex/{contracts,client,tool-events}.ts` and colocated tests; create `services/mercurial/codex-runner/{runner.py,test_runner.py,README.md}`.

**Interfaces:** Produce the shared types above; `createCodexInferenceClient(options: { socketPath: string; spoolPath: string }): CodexInferenceClient`; `createCodexGmailClient(options: { socketPath: string; spoolPath: string }): CodexGmailClient`; `parseCodexToolEvent(value: unknown, binding: CodexMailboxBinding, operation: CodexGmailOperation): CodexToolEvent | null`. Socket records are version 1, bounded JSON lines, with job ID/request hash/sequence on every event and terminal result. Use one active runner job at a time.

- [ ] Write Node bridge tests and Python real-child tests for `complete_event_required`, `wrong_account_or_operation_rejected`, `stdin_prompt_preserves_long_input`, `cancel_kills_child_and_helper`, `socket_disconnect_cancels_job`, and `private_artifacts_reject_symlinks`. Assert no success without exit 0 plus a completed turn and valid bound output; errors remain safe codes.
- [ ] Run `pnpm --filter @lpst/mercurial test -- lib/codex` and `python3 -m unittest discover -s services/mercurial/codex-runner -p 'test_*.py'`; confirm the missing runner/client cases fail.
- [ ] Implement fixed executable/model/effort flags, ephemeral execution, read-only/no-approval policy, no shell/subagents/web and finite operation allowlists. Feed full UTF-8 prompts through stdin (`-- -`) so Linux argument limits cannot truncate long native pages; put `--` after image arguments. Disable all apps for inference. Each Gmail job enables only its requested tool and selected link from the four approved tools/two configured links. Bound each CLI call to 480 seconds or the caller's shorter deadline.
- [ ] Implement Unix peer authorization, immutable manifest/hash verification, size/path checks, fresh private job directories, bounded streaming of actual completed MCP calls, and TERM/KILL of the process group on deadline/cancellation. Never accept assistant prose as a tool event. Return attachment events immediately, before waiting for final model output.
- [ ] Re-run both suites and typechecking. Inspect fake-child environment/arguments to prove no application secrets or shell commands reach Codex. Commit `feat: add isolated Codex runner bridge`.

### Task 3: Every extraction and review stage through Codex

**Files:** Create `apps/mercurial/lib/extraction/codex-provider.ts`, `codex-provider.test.ts`, `codex-pipeline.test.ts`; modify `index.ts`, `provider.ts`, `role-provider.ts`, `native-party-provider.ts`, `native-party-atom-provider.ts`, `visual-party-provider.ts`, `openai-financial-schema.ts`, `openai-financial-instructions.ts`, and relevant pipeline tests.

**Interfaces:** Produce `dispatchCodexInference(request: CodexInferenceRequest, client?: CodexInferenceClient, signal?: AbortSignal): Promise<unknown>`. Add `codexInfer?: CodexInferenceClient` to `ExtractionDependencies` and stage options. Reuse the stage's current prompt/content/schema builders and post-response validators, forwarding one frozen profile and deadline.

- [ ] Write `all_stages_use_subscription_and_no_fetch`, `codex_bypasses_legacy_screening_before_config`, `all_original_pages_and_text_are_sent`, `wrong_page_or_profile_is_rejected`, and `missing_units_stay_null_and_held`. With throwing HTTP/screening fakes, exercise financial/recovery, role, native and visual review; assert zero external API dispatch even when legacy credentials/configuration exist. Assert V3 selection is rejected for Codex.
- [ ] Run `pnpm --filter @lpst/mercurial test -- lib/extraction/codex-provider.test.ts lib/extraction/codex-pipeline.test.ts`; confirm failure on missing adapters.
- [ ] Route Codex before API-key/request handling, with the existing strict financial instructions/schema and each review's exact schema. Preserve source-only native/visual validation and locally built hashes/context. Ordinary full financial extraction supplies classification; bypass Clef/Decisions configuration and dispatch entirely for this profile. Do not expand historical screening or V3 authority.
- [ ] Enforce profile-aware shared/per-stage deadlines and existing request/result/page/image limits. Reject incomplete output rather than repairing values or shortening input. Preserve semantic issue/party checks after schema parsing.
- [ ] Run focused tests plus the existing model-profile, OpenAI, native, visual and source-context suites; typecheck. Commit `feat: route Mercurial inference through Codex subscription`.

### Task 4: Tenant-bound mailbox checkpoint and ledger

**Files:** Modify `libs/mercurial/database/prisma/schema.prisma`; create migration `20261010000000_codex_mailboxes/migration.sql`; modify `scripts/mercurial/schema-assertions.sql` and upgrade fixtures/assertions. Create `apps/mercurial/lib/codex/bindings.ts`, `lib/imports/codex/checkpoints.ts` and their database tests.

**Interfaces:** Produce `registerCodexMailbox(context: AccessContext, binding: CodexMailboxBinding): Promise<void>` and `disconnectCodexMailbox(context: AccessContext, mailboxId: string): Promise<boolean>`. Export `withCodexMailboxLease<T>(context: AccessContext, mailboxId: string, work: (lease: CodexMailboxLease) => Promise<T>): Promise<T>`. `CodexMailboxLease` exposes `persistSearchPage(messageIds: readonly string[], nextPageToken: string | null): Promise<void>`, `acknowledgeMessage(messageId: string, attachments: readonly CodexAttachmentAcknowledgment[]): Promise<void>`, and `completeWindow(): Promise<void>`; mutations require the same live token/revision, current owner and tenant. `CodexAttachmentAcknowledgment` contains `attachmentId`, `externalId`, nullable `documentId`, `status: "queued" | "duplicate" | "failed"` and optional safe `errorCode`; terminal failed acknowledgments remain failed source work, not successful messages.

- [ ] Write `foreign_tenant_binding_rejected`, `owner_removed_or_disconnected_fences_commit`, `cursor_waits_for_durable_messages`, `expired_page_token_restarts_same_window`, and `r2_then_crash_retries_without_duplicate`. Use disposable PostgreSQL and raw SQL to verify real tenant constraints and immutable exports.
- [ ] Run `pnpm mercurial:verify:database`; new table/operation assertions must fail until implemented. Preserve the existing rejected-cleanup and historical checksum gates.
- [ ] Add `CodexMailbox` (`codex_mailbox`) and `CodexMessage` (`codex_message`): existing owner/establishment binding, unique tenant/Google identity, frozen window/cursor/status, attempts/backoff/lease/revision, safe error/timestamps, and complete message attachment acknowledgments. Use composite tenant references, nonnegative counters and paired lease fields in migration SQL. App OAuth records remain separate. Access checks run before source storage and again before commits.
- [ ] Use the establishment's `historyMonths`, seven-day overlap and first-run-of-month rolling-history rescan. Freeze range boundaries; retain search/message work when bounded runs end. Terminal failures remain visible, and incomplete attachment manifests never count as complete messages.
- [ ] Re-run full database qualification: exactly twenty-two application tables, unchanged existing business constraints/checksums, retained old rows, new tenant/CAS failures and repeat-migration equality. Commit `feat: persist Codex mailbox collection progress`.

### Task 5: Verified originals, daily controller and deferred imports

**Files:** Create `apps/mercurial/lib/codex/download.ts`, `lib/imports/codex/{collector,daily}.ts`, `scripts/import-codex.ts` and their tests; modify `lib/imports/index.ts`, `route-budget.ts`, worker-budget/profile tests, document upload/retry routes, Gmail callback/sync/cron dispatch seams.

**Interfaces:** Produce `downloadCodexOriginal(event: CodexToolEvent, binding: CodexMailboxBinding, signal?: AbortSignal): Promise<{ bytes: Uint8Array; filename: string; hash: string }>` and `runCodexDaily(context: AccessContext, options: { deadline: number; maxDownloads: number; maxAttempts: number; gmail: CodexGmailClient; infer: CodexInferenceClient }): Promise<{ downloaded: number; attempted: number; pending: number; failures: number; suspended: boolean }>`. Forward `codexInfer` through `ImportDependencies` and the existing extractor seam. Export `importTiming(profile: ModelProfile): { minimumWorkerBudgetMs: number; leaseMs: number; defaultWorkerBudgetMs: number }`; Codex values are `901_000`, `960_000`, and `925_000`, preserving the existing 1-second assessment admission and 35-second drain reserves. A valid default must exceed admission; other profiles retain their current values.

- [ ] Write `only_attachment_file_uri_can_download`, `signed_link_consumed_before_turn_finishes`, `redirect_size_magic_or_hash_mismatch_rejected`, `duplicate_origins_are_idempotent`, `late_mail_monthly_rescan`, and `quota_after_commit_preserves_work_without_fallback`. Use synthetic MCP envelopes with the observed `structured_content.file_uri.download_url` structure; never copy real captures into tests.
- [ ] Write `codex_claim_needs_901_seconds_and_960_second_lease`, `stale_codex_lease_cannot_publish`, `http_codex_import_is_deferred`, and `daily_stops_at_50_downloads_6_attempts_7200_seconds`. A 925-second default admits work while a 900-second remaining budget leaves an unstarted task untouched. Verify legacy budget/attempt behavior still passes and budget expiration does not consume an unstarted attempt.
- [ ] Run `pnpm --filter @lpst/mercurial test -- lib/codex/download.test.ts lib/imports/codex lib/imports/worker-budget.test.ts lib/imports/route-budget.test.ts`; confirm new failures.
- [ ] Verify actual account/profile and each requested message/attachment against its event. Stream-download only the original-file locator from the completed attachment tool: reviewed HTTPS `*.oaiusercontent.com` `/files/.../raw` locator, no redirects/auth forwarding/private destinations, 25-second bound and existing `MAX_PDF_BYTES`/magic/declared-size/hash checks. No email-body URL or extraction-preview fallback.
- [ ] Pass originals through `enqueuePdf` with tenant-scoped namespaced Gmail external IDs and null app connection ID; acknowledge only committed R2/import receipts. Drain existing durable originals even if collection fails. Use ordinary assessment/persistence and guarded owner re-extraction, never direct SQL to obtain prices. Resolve matching provider budgets before claims; Codex leases are `960_000` ms and HTTP dispatch is deferred.
- [ ] Implement credential-free `--help`, explicit existing owner/establishment bindings and bounded `collect`, `drain`, `daily` CLI operations. No automatic workspace/membership creation or automatic suspension reset. Re-run database qualification and CLI tests. Commit `feat: collect and drain Codex mailbox imports`.

### Task 6: Existing interface exposes server-managed sources

**Files:** Modify `apps/mercurial/lib/gmail/public.ts`, `app/api/mailboxes/route.ts`, `[id]/route.ts`, `[id]/sync/route.ts`, `app/views/{settings-view,documents-mercurial-view}.tsx`, `app/tracker.tsx`, mailbox route tests; create `lib/codex/public.ts` and tests.

**Interfaces:** Extend `PublicGmailConnection` with optional `transport: "app-oauth" | "codex-subscription"` (absent retains app OAuth behavior) and `scheduleManaged?: boolean`. Produce `listCodexMailboxes(context: AccessContext): Promise<PublicGmailConnection[]>`; public DTOs exclude Google/link IDs, tokens, storage locators and raw errors.

- [ ] Write tests that list both source kinds tenant-safely, show last success/pending/suspension, disconnect only an owned source and fence its lease, and keep a Codex source out of direct API sync. Assert no provider names/technical account IDs leak into ordinary product flows; useful connection type and schedule status remain visible.
- [ ] Run the mailbox route/public tests; confirm missing Codex sources/actions fail.
- [ ] Merge safe source summaries into the existing list. Route Codex disconnect locally; communicate external reconnect instructions and an operator binding update. Server-managed sync retains a deferred/pending receipt rather than invoking app OAuth or an HTTP extraction. Preserve existing OAuth routes and application sign-in.
- [ ] Run focused routes, auth/origin checks and UI typechecking. Verify saved document observations/status use existing views. Commit `feat: show scheduled Codex sources in Mercurial`.

### Task 7: Package the real worker and runner

**Files:** Modify `apps/mercurial/{package.json,Dockerfile}`, `scripts/verify-deployment.ts`, `deploy/hetzner/compose.yaml` and packaging tests; add `deploy/hetzner/scripts/install-mercurial-codex.sh`, `systemd/lpst-mercurial-codex-runner.service` and isolated Linux installer tests.

**Interfaces:** The existing Mercurial image includes a `/worker` production installation and `scripts/import-codex.ts`, executable with `node --conditions=react-server --import tsx /worker/apps/mercurial/scripts/import-codex.ts`. A Compose `mercurial-codex-worker` job uses that same immutable `MERCURIAL_IMAGE`, with no published ports and only the protected bridge directory mounted. Produce trusted installer arguments `<verified-payload> <protected-binding-input>`; no arbitrary URL/command inputs.

- [ ] Write real Linux tests for worker `--help` without credentials, native PDF rendering and bridge access, root-owned installer/staging ancestors, binary/helper digest mismatch, existing-login preservation, correct socket group/peer access and unreadable authentication from the worker container. Test installer rollback/idempotence and no timer activation.
- [ ] Run `pnpm --filter @lpst/infra test:deploy` and deployment verifier; confirm the missing worker/installer cases fail.
- [ ] Move existing pinned `tsx` 4.23.15 to application production dependencies. Add a separate filtered production install stage copied to `/worker`, with generated database source and workspace manifests, patches and prepare hook preserved. Keep HTTP standalone layout/startup intact. Trace/qualify both entrypoints and real native packages.
- [ ] Pin official CLI 0.160.0 and its same-version code-mode helper. The verified `codex-x86_64-unknown-linux-musl.tar.gz` SHA-256 is `306865417d4ee7a927785852910a527f41e1e159add390ac5ae3accb67d44a13`; `codex-code-mode-host-x86_64-unknown-linux-musl.tar.gz` is `ac6cd6288f0e39f46a33eba1cfd37711651f14f33dbc73d6a1b82eb45e038cac`. Record these public digests in the installer. Adopt the existing authenticated isolated account only while quiescent, preserving its credential file and ownership on this same host. Do not copy authentication to another runner. Install read-only app/account policy and root-owned runner code/service; daemon has no app secrets or Docker membership.
- [ ] Establish peer-authorized bridge/spool permissions for the Node worker and runner, separate from the runner's 0700 home. Use a dedicated `lpst-codex-bridge` group with GID 62866, rejecting a conflicting existing owner; the Node job uses its verified UID 1000 and that supplementary group. Do not grant the runner the deploy or Docker group. Spawn Codex with an explicit filtered environment. Verify no Neon/R2/API credentials or Docker socket are visible in real child processes. Re-run deployment/Linux tests and commit `feat: package isolated Mercurial Codex workers`.

### Task 8: One protected scheduler and coordinated rollout

**Files:** Modify `infra/src/{mercurial-config,mercurial-mailbox-schedule,mercurial-runtime}.ts`, `infra/index.ts`, colocated mock tests, `deploy/hetzner/scripts/install-mercurial-mailboxes.sh`, `sync-mercurial-mailboxes.py`, `deploy-service.sh`, service/timer units and deployment tests. Add `deploy/hetzner/scripts/run-mercurial-codex.sh` and `infra/src/mercurial-codex.ts` for the protected runner installation. Update `infra/Pulumi.prod.yaml.example`, host/production runbooks and workflow contracts.

**Interfaces:** Add `runner: "http" | "codex"` to `mercurialMailboxSchedule` (absent remains HTTP). Add protected `mercurialCodex: { reconcileGeneration: string; bindings: CodexMailboxBinding[] }` configuration with exactly the two approved bindings encrypted as operator inputs. `createMercurialCodexRuntime(config: MercurialCodexConfig | undefined, host: MercurialHost, runtime: pulumi.Resource | undefined): command.remote.Command | undefined` owns protected retained `lpst-mercurial-codex-runtime`; absent configuration creates no resource. Codex activation requires installed runner, compatible worker image and protected owner bindings. The existing retained scheduler resource/name and explicit `enabled` switch stay authoritative. A fixed root-owned worker launcher runs the qualified Compose job, never arbitrary container commands.

- [ ] Write tests for absent/default HTTP mode, explicit Codex mode, invalid/missing dependencies, protected/retained no-replacement updates, and `enabled:false` stopping/draining work. Verify Codex calendar `03:00 UTC`, `Persistent=true`, no boot/five-minute repeat triggers and no concurrent runs. The job stops at 7,200 seconds; service `TimeoutStartSec=7500` includes the 120-second lock wait and cancellation/cleanup reserve. Test deployment cancellation/draining and lock ordering.
- [ ] Run `pnpm --filter @lpst/infra exec vitest run src/mercurial-mailbox-schedule.test.ts src/mercurial-codex.test.ts` and `pnpm --filter @lpst/infra test:deploy`; confirm new mode cases fail.
- [ ] Extend reviewed artifact staging under protected ancestors and Command bytes, preserving ignored replacement triggers and pinned SSH verification. Runner installation must precede scheduler reconciliation, while activation remains false. Use a dedicated import lock for long inference and the existing deploy lock for installation/rollout; stop/drain import work before worker image/bridge updates. Keep private configuration out of logs/arguments/history.
- [ ] Configure the worker/web provider to Codex/Max and disable legacy AI dispatch; leave protected legacy resources for recovery. Preserve GitHub mailbox workflow disabled/guard false and all unrelated services/backups. Add meaningful auth/quota/failure monitoring using the existing path without customer response bodies.
- [ ] Run infra typechecking, Linux suites, workflow contracts, `pnpm check`, `pnpm test:tooling`, production audit and the full app database/deployment gates. Commit `feat: schedule daily Codex Mercurial imports`.

### Task 9: Private qualification, deployment and daily activation

**Files:** Create a private ignored run manifest/reference/capture directory; update `docs/operations/mercurial-production.md` only with aggregate verified evidence and durable operator recovery references, and reconcile durable runtime notes in `apps/mercurial/AGENTS.md`. No real PDFs, account identifiers or credentials in committed fixtures/logs.

**Interfaces:** Consume Tasks 1–8 unchanged. Produce source-bound corpus reports, exact artifact/image qualification, ordinary R2/Neon/UI readback, and installed single-timer evidence. Keep planned work distinct from observed results.

- [x] Freeze independent reference hashes before first measurements. Exercise all available real originals and synthetic scanned/multipage/mixed-buyer/missing-unit/oversized controls through the exact worker and full assessment pipeline. Preserve first attempts; score raw transcription separately from eligibility. The owner explicitly accepted daily data with price holds on 2026-10-11: require accurate source observations, no unsafe admitted prices, correct visible holds and reusable records in the real owner interface. Preserve earlier failed price-usefulness measurements; a usable inventory price is deferred as a first-release requirement. Missing historical formats remain a coverage limitation.
- [x] Run `pnpm mercurial:verify:database` before building, `pnpm mercurial:typecheck`, synthetic-environment `pnpm mercurial:build`, `pnpm mercurial:verify:deployment`, root checks and Linux qualification. Require fresh whole-branch review under the selected execution method; fix findings before release.
- [x] Prepare a frozen compatible image/digest, additive migration and encrypted recovery pairs. Confirm current Neon owners/memberships, no active leases and exact historical migration checksums. Install the reviewed root-owned deployment-helper update separately through trusted pinned SSH; staged runtime configuration cannot replace privileged entrypoints. Suspend/drain every Mercurial writer before applying committed migrations and rolling out the matching image through that qualified helper. Save/inspect/apply only the refreshed Pulumi plan that changes the intended Codex resources/runtime/scheduler; keep scheduling false and preserve server/Primary IP assignments.
- [x] Register the two previously verified mailbox bindings for the actual existing owner/establishment. Run one bounded installed service job. Verify exact original hash in R2, committed source/message/import receipts, persisted observations and authorized Documents/mercuriale readback. Verify interruption/reauthorization handling without alternate-provider calls. Remove owned diagnostics and temporary verification sessions.
- [x] Only after all gates pass, reconcile the existing timer to Codex enabled, verify next firing/non-overlap/restart behavior, and record backlog counts separately from service success. Report remaining holds or incomplete formats plainly. Recovery uses a schema-compatible image that still reads Sol/Codex records; suspend/drain first and retain all new originals/observations.

Completed on 2026-10-11 for the explicitly approved daily-data-with-price-holds release. The exact source/image, failed first measurements, successful second installed service, compatible recovery and single daily activation are recorded in `docs/operations/mercurial-production.md`; queued backlog and deferred price utility remain explicit.

## Execution handoff

Recommended development method: Native in this chat, because the bridge, model profile, leases and persistence interfaces are tightly coupled and one worker can keep their changes coherent. Complete one fresh whole-branch review before production release. Runtime inference is Codex subscription work under either development method.

The owner approved this plan and native execution on 2026-10-10, then accepted daily data with price holds on 2026-10-11. Implementation and the amended first-release deployment are complete. The concise review points are: all live AI through the subscription; existing Mercurial R2/Neon/interface; one daily timer; visible retries/holds; actual-source and installed-service verification before activation.
