# Align Gmail pagination with the connected tool contract

**Goal:** Continue the frozen mailbox window beyond the first search page, then qualify and restore the existing daily importer.

**Evidence:** The first installed visual-abstention qualification dispatched the exact stored search but received `INVALID_ARGUMENT` at `argument_binding`. Its request used `page_token`; the connected `gmail.search_emails` contract declares `next_page_token`. The private first request, source-bound receipt and partial progress remain preserved.

**Design:** Map the unchanged internal `pageToken` into `next_page_token` in the request prompt and both event verifiers. Require the exact selected account, query, token and result limit. Reject the obsolete field, unexpected arguments and foreign scope. Preserve stored windows, durable message IDs, attempt counters, originals, audits, billing/price checks and the fixed Codex profile/deadlines. No schema or migration changes are needed.

- [x] Reproduce the rejected wire argument with synthetic client, completed-event and protected-runner regressions; retain the first failures.
- [ ] Correct the request and verifiers, qualify the full database suite and Linux deployment/runtime tests, and review the frozen source.
- [ ] Qualify the immutable Linux artifact and a fresh compatible stopped-writer recovery of current production progress.
- [ ] Deploy the exact image and reconcile the matching protected Codex runner through reviewed saved refreshed plans, retaining actual authentication ownership.
- [ ] Qualify an actual source-bound paginated search and the normal installed service while its timer is disabled. After success and exit zero, restore only the protected daily calendar and record backlog and failure state.
