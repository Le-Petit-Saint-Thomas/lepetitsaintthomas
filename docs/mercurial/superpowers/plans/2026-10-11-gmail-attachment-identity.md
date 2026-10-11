# Preserve Gmail attachment identity across fresh download locators

**Goal:** Repair the source suspension found by the normal installed importer, then qualify and restore its existing daily calendar.

**Evidence:** All three Gmail calls in the second installed qualification succeeded. The same message and MIME part returned a different opaque `attachment_id`, so the retained legacy manifest mismatch suspended collection before any download or extraction. The failed run, 189 durable message IDs, existing PDFs and all prior attempts remain preserved privately. [Gmail documents `partId` as immutable](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages#MessagePart).

**Design:** Key new manifests, acknowledgments and source identities by the immutable MIME part ID within the exact selected account/message. Bind each download to its fresh complete opaque locator. Keep strict metadata, source, owner, lease, size, hash and pricing validation. An entirely unacknowledged complete legacy manifest can upgrade once with an append-only prior snapshot; accepted legacy receipts, changed stable/count manifests, unsupported or mixed identities, exhausted attempts and a full recovery history cannot upgrade. Retain applied migration bytes, windows, cursors, originals, receipt history, the fixed Codex profile and deadlines.

- [x] Reproduce locator rotation and missing/duplicate part identity failures against real disposable PostgreSQL; preserve the first failures.
- [ ] Implement stable identity and bounded audited compatibility, run the full database/type/deployment gates and independently review the frozen source.
- [ ] Qualify the immutable Linux artifact and fresh compatible stopped-writer recovery of current production progress.
- [ ] Deploy the exact merged artifact, verify the selected profile and resume the suspended source through the existing owner recovery CLI without resetting progress.
- [ ] Qualify the ordinary installed service with its timer disabled. Only success and exit zero permit restoring the protected 03:00 UTC calendar; record backlog, held prices and retained historical failures.
