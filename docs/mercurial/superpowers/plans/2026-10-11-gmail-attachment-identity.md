# Preserve Gmail attachment identity across fresh download locators

**Goal:** Repair the source suspension found by the normal installed importer, then qualify and restore its existing daily calendar.

**Evidence:** All three Gmail calls in the second installed qualification succeeded. The same message and MIME part returned a different opaque `attachment_id`, so the retained legacy manifest mismatch suspended collection before any download or extraction. The failed run, 189 durable message IDs, existing PDFs and all prior attempts remain preserved privately. [Gmail documents `partId` as immutable](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages#MessagePart).

**Design:** Key new manifests, acknowledgments and source identities by the immutable MIME part ID within the exact selected account/message. Bind each download to its fresh complete opaque locator. Keep strict metadata, source, owner, lease, size, hash and pricing validation. An entirely unacknowledged complete legacy manifest can upgrade once with an append-only prior snapshot; accepted legacy receipts, changed stable/count manifests, unsupported or mixed identities, exhausted attempts and a full recovery history cannot upgrade. Retain applied migration bytes, windows, cursors, originals, receipt history, the fixed Codex profile and deadlines.

- [x] Reproduce locator rotation and missing/duplicate part identity failures against real disposable PostgreSQL; preserve the first failures.
- [x] Implement stable identity and bounded audited compatibility, run the full database/type/deployment gates and independently review the frozen source.
- [x] Qualify the immutable Linux artifact and fresh compatible stopped-writer recovery of current production progress.
- [x] Deploy the exact merged artifact, verify the selected profile and resume the suspended source through the existing owner recovery CLI without resetting progress.
- [x] Qualify the ordinary installed service with its timer disabled. Only success and exit zero permit restoring the protected 03:00 UTC calendar; record backlog, held prices and retained historical failures.

PR #72 deployed the qualified immutable image. The profile-verified existing owner CLI preserved all progress, and the normal collector completed the prior suspended message with one appended identity audit. The actual installed service completed 50 downloads and six document attempts with exit zero, zero new failures and zero active leases. Its 106 source-bound jobs passed; all six non-purchase sources created zero prices and the three prior prices were preserved. The protected 03:00 UTC calendar is enabled. All 26 resource identities/protections and the other five containers were retained. At qualification, 86 document tasks and 125 source messages remained queued; production was not erased. See the production runbook and durable private execution record for immutable evidence.
