# Daily Mercurial imports through Codex and Gmail

Status: owner approved on 2026-10-10, conditional on all live AI work using Codex workers through the Codex subscription. The server feasibility trial is complete; production integration and scheduling are not enabled.

## Outcome and agreed choices

Run invoice collection and PDF extraction daily on the existing Hetzner server, using its independently authenticated Codex CLI and the owner's ChatGPT subscription. Read only the two Gmail accounts selected by the owner. Use `gpt-6.1-sol` with `max` reasoning effort. Save the original PDFs in Mercurial's private R2 storage and the resulting observations in its existing Neon PostgreSQL database, visible through the existing Documents, mercuriale and inventory interfaces.

Success means new PDFs arrive without a laptop being awake, survive a restart, retain their exact source, and produce reusable observations. A completed extraction can retain held prices when the source cannot establish a unit, buyer or financial basis. The stronger model does not change Mercurial's admission rules.

On 2026-10-11 the owner explicitly accepted daily data with price holds for the first release. Qualification requires accurate source observations, preserved originals, correct holds, recovery, the installed service and a genuine owner-interface readback. A usable inventory price is deferred as a release requirement. Preserve the failed price-usefulness measurements; this choice does not change their results or authorize prices unsupported by the source.

The owner selected this server/subscription approach over a separate database. Alternatives remain useful recovery choices: direct API extraction gives ordinary application transport with separate API billing; a laptop can run the same worker but depends on power, connectivity and sleep settings. Neither is an automatic fallback in this design.

## Evidence and its limits

The private 2026-10-10 trial verified both exact Google identities through distinct server Gmail plugin connections, searched both accounts, and processed one complete original PDF through Sol Max. All four billed rows and fifteen independently checked numerical values matched the original. Structured observations survived a SQLite transaction, independent readback, integrity checking and backup readback. That SQLite database is disposable verification material, not the production destination. No Mercurial business records were written.

The initial Gmail attachment response was explicitly truncated. The CLI's resource reader could not resolve its full extraction URI. The successful run instead downloaded the exact original from the attachment tool's short-lived original-file link, checked its byte count and SHA-256, rendered every page, and supplied the complete page image and native text. It took about 205 seconds. This establishes feasibility for one invoice, not full extraction, billing-proof or backlog qualification. Missing billed units remained null.

Private PDFs, independent reference answers, tool events, connection identifiers and receipts stay in ignored operator storage. Preserve the first incomplete measurement alongside the successful measurement.

## Architecture and boundaries

```mermaid
flowchart LR
    G[Two selected Gmail accounts] --> C[Codex Gmail collector]
    C --> W[Trusted Mercurial worker]
    W --> R[Private R2 originals]
    W --> Q[Existing PostgreSQL import queue]
    Q --> P[Complete PDF processing]
    P --> S[Codex Sol Max extraction]
    S --> A[Mercurial validation and assessment]
    A --> D[Existing PostgreSQL observations]
    D --> U[Mercurial interface]
```

The trusted worker owns membership checks, source downloads, R2/Neon access, queue claims and persistence. A separate unprivileged Codex runner owns its own ChatGPT session and launches bounded `codex exec` processes. The Codex process receives source material and schemas, with no application database, R2, deployment or Docker credentials.

Use a local Unix-socket bridge between the worker and runner, with fixed request types, peer authorization and bounded private input/output directories. Requests name a server-created job and source hash; they cannot supply executable commands, arbitrary paths or model overrides. The worker creates immutable inputs, validates returned artifacts, and rejects stale job/lease bindings. The runner has no database writer. Both are deployed from reviewed, pinned artifacts; the trial scripts are not installed as product code.

The collector enables only Gmail `get_profile`, `search_emails`, `read_email` and `read_attachment`. Other plugins and Gmail tools are disabled. Only the two configured connection IDs receive automatic approval; other connections require approval and the noninteractive runner denies it. Collection sessions disable shell tools, subagents and web search. Financial extraction sessions disable Gmail as well. The controller checks actual tool events and arguments, rather than trusting a model's claim that it called a tool.

## Gmail collection and durable progress

At each collection, verify the selected link's actual Google account ID and email against the protected operator binding. A mismatch suspends that source. Reconnecting a mailbox requires an owner-controlled update of its link binding and a fresh profile check; it never silently substitutes another connected account.

Gmail MCP collection uses paginated searches, not Gmail API history cursors. Search `has:attachment filename:pdf -in:spam -in:trash` over fixed date windows. Do not restrict production discovery to subject words such as invoice or facture. Initial history uses the establishment's configured history period, currently twelve months. Freeze each catch-up window before starting; fully enumerate and durably record its messages before advancing it. Incremental runs overlap completed windows by seven days. The first daily run of each calendar month schedules re-enumeration of the configured history window, resumed across later bounded runs, to catch older mail imported later. Duplicate message/attachment identities and content hashes make repeated searches harmless. An expired page token restarts that same window; it never advances the boundary.

Add two additive, tenant-bound PostgreSQL tables: a Codex mailbox binding/checkpoint and its message ledger. Bind each mailbox to an existing owner membership and establishment; include status, bounded-search progress, leases, revisions, backoff and safe failure codes. Message records retain a complete attachment manifest and acknowledgment state. They become complete only after every relevant PDF has an R2 original and committed ordinary import receipt, or a visible terminal source failure. A failed message does not disappear through cursor advancement. No tokens from ChatGPT are stored in these tables.

Keep app-managed `GmailConnection` and its OAuth/history tables intact. Do not create fake app OAuth connections for plugin accounts. New document origins use the existing `gmail` kind, a null app connection ID and a deterministic namespaced external ID derived from the verified Google identity, message ID and attachment ID. Keep the full attachment binding privately in the new message ledger. Existing tenant-scoped content-hash deduplication can associate a repeated original without creating another document.

Capture attachment tool results as they complete. Download their original-file links immediately, before expiry, outside the model. Accept only the verified tool result's HTTPS original-file locator, with reviewed host/path restrictions, no redirects or forwarded credentials, bounded time/size, PDF magic, declared-size checks and hashing. Never download links embedded in email bodies. Missing, expired, incomplete or invalid originals remain visible retryable/terminal source failures according to existing failure policy. A text preview is not a substitute for an original.

## Extraction and Mercurial persistence

Add a distinct server-only `codex-subscription` transport with fixed Sol/Max selection. The current direct OpenAI profile is fixed Luna and must remain distinct. Extend the extraction model contract and persisted private profile binding without assigning Sol the independently qualified DeepSeek V3 authority. Every financial, recovery and party-review stage uses the same frozen profile; no API key, model or provider fallback occurs.

When this profile is active, every live AI stage uses Codex subscription workers. Disable the legacy Clef and direct API screening paths before their configuration or transports can dispatch. Document classification happens in the complete ordinary Sol extraction. Retain historical screening receipts and protected infrastructure for compatible recovery, but make no Clef, DeepSeek, OpenCode or direct OpenAI API request in the active Codex workflow. Authentication, quota and schema failures remain failures rather than switching providers.

Use the existing bounded PDF reader and full-page renderer on the R2 original. Preserve source hashes, original page numbers and existing text/image limits. Send the complete required pages, complete supported native text, Mercurial's strict financial schemas and existing instructions through `codex exec --output-schema`. Native text that cannot be supplied completely within its limit contributes no native provenance; use the complete rendered page under the existing rules. Truncated inputs/outputs, missing pages, refusals and malformed responses fail visibly. Local source context, model/profile and image bindings are generated by trusted code after parsing, never accepted as model-created authority.

Reuse `enqueuePdf`, ordinary import-task processing, assessment and transactions. Keep printed decimal observations as strings, original evidence, held rows, inventory references and immutable exports. The trial's smaller JSON schema is not a production import interface. Do not write invoice rows directly from its SQLite database or JSON. Existing held documents obtain new observations only through the guarded owner re-extraction operation.

Codex extraction gets a provider-specific 900-second full-document ceiling and a 480-second per-inference ceiling, within one shared deadline. The worker's matching lease covers that window plus 60 seconds for assessment/persistence. Admission checks, cancellation, fenced claims and attempt limits remain unchanged. Other providers retain their existing deadlines. Kill the entire CLI process group on timeout and preserve a private failure receipt. Claim no new document unless the remaining job budget covers its complete extraction/persistence window.

Uploads and retries persist deferred tasks when this profile is selected; HTTP requests do not launch long Codex processes. The dedicated worker drains stored originals even when a mailbox collector fails. Selecting this provider must update the request/worker budget seams together, not only an environment variable.

## Interface and operating policy

Documents and invoice observations use existing Mercurial views and authorization. Extend Mailboxes with server-managed Codex sources, last successful collection, outstanding work, suspension and safe error state. Show the externally managed connection status without exposing link IDs or presenting app OAuth consent as its credential. Owners can disconnect a source locally and fence collection; reconnecting directs them to the ChatGPT plugin settings and an operator binding update. Existing app-managed mailbox behavior remains available when not selected for Codex collection.

The existing protected Pulumi mailbox scheduler gains an explicit runner mode. In Codex mode it runs the trusted worker daily at the existing 03:00 UTC time, persistently catching up after downtime. Remove the five-minute repeat behavior for this mode. Its initial bound is two hours, at most fifty newly downloaded PDFs and six extraction attempts per run; remaining work stays durably queued for the next run. Visible counts distinguish successful progress from a completed backlog. Limits can be reviewed after measuring the qualified corpus and subscription usage.

Use one scheduler. Keep the existing HTTP collector suspended for Codex-managed sources, the GitHub mailbox workflow disabled and its guard false. Queue leases also protect against manual workers. Installation and rollout use the shared deployment lock; long inference uses a separate import lock so it does not hold up ordinary app deployment. A deployment suspends and drains the worker before changing its compatible image/bridge artifacts. The owner can still request a supervised bounded drain through the operator command.

Retain the dedicated server login and file-backed refresh mechanism. Authentication expiry, subscription limits or plugin authorization failure suspend visibly, preserve queued originals and fail the service. Human reauthorization may still be needed. Do not copy the session to another machine, cycle credentials, change billing or fall back to a paid API. Journals contain bounded counts and correlated safe codes; private events and signed source links have protected storage and retention. Notify only for meaningful failure or required owner action through the existing monitoring path.

## Qualification, rollout and recovery

1. Qualify fresh and upgraded disposable PostgreSQL databases with the two additive tables, tenant constraints, membership removal, immutable exports, leases and duplicate source/hash behavior. Preserve every applied migration byte.
2. Test actual CLI argument construction, full page/text delivery, tool-event validation, expired original links, interrupted downloads, malformed/truncated output, process-group cancellation, stale leases and schema roundtrips. Use synthetic fixtures in committed tests.
3. Run the real private invoice corpus through the exact new provider and ordinary import/assessment pipeline, including scanned, multipage, mixed-buyer, missing-unit and oversized controls. Freeze independent references before first measurements. Require correct observations, correct visible holds and no unsafe prices. Under the owner's 2026-10-11 first-release choice, verify reusable source observations in the ordinary owner UI; usable inventory prices remain deferred. Preserve failed measurements and report incomplete format coverage separately.
4. Build and qualify the actual Linux deployment artifact, source rendering and isolated runner/bridge. Stage encrypted recovery pairs and apply reviewed runtime/scheduler changes through the existing pinned-SSH/Pulumi process. Do not enable the daily timer until a supervised installed-service run saves an original to R2, commits its ordinary Neon import, and verifies the authorized UI readback.
5. Activate the single timer and verify its installed mode, next firing, bounded non-overlap, restart behavior and meaningful failure reporting. Record backlog counts separately. Preserve the old provider configuration, scheduler configuration, protected screening resource and compatible application image for recovery.

Rollback first suspends the timer and drains the worker. Restore a qualified recovery image/provider and scheduler mode with the additive tables retained; never drop new observations or rewrite migration history. The recovery image must still read Sol observations and the new mailbox status schema, even with Codex disabled; the pre-feature image is not a compatible rollback target after these records exist. New originals and import receipts survive a rollback. Restore old scheduling only after its own installed-service qualification succeeds.

The next artifact is a reviewed implementation plan against these boundaries. This design does not itself authorize claiming production extraction or daily scheduling is complete.
