# Mercurial V2 HTTP boundaries

All routes use the Node runtime and the existing authenticated Google session. The server resolves the establishment from session membership; a client cannot submit an establishment or user identifier. Every business query must include the resolved establishment. Mutating routes reject foreign origins. Decimal quantities and amounts are strings; business dates are `YYYY-MM-DD`.

Successful objects use the shared contracts in `apps/app/lib/contracts.ts`. Errors return `{ error: string, code?: string, lineIds?: string[] }`. Revision conflicts use HTTP 409. An incomplete export uses HTTP 422 and identifies the affected lines. No error body contains provider output, private storage locators, credentials, or extracted document text.

| Route | Input | Response |
| --- | --- | --- |
| `GET /api/v2/mercuriale` | `date` query | `{ rows: MercurialeRow[] }` |
| `GET /api/v2/mercuriale/history` | `variantKey`, optional `date` query | `{ rows: MercurialeRow[] }`, newest first |
| `GET /api/v2/inventories` | — | `{ inventories: Inventory[] }` |
| `POST /api/v2/inventories` | `{ date }` | `Inventory`, HTTP 201 |
| `GET /api/v2/inventories/:id` | — | `Inventory` |
| `PATCH /api/v2/inventories/:id` | `InventoryPatch`, matching URL id | `Inventory` after the atomic edit |
| `POST /api/v2/inventories/:id/exports` | `{ revision }` | immutable `ExportSnapshot`, HTTP 201 |
| `GET /api/v2/exports/:id` | — | private XLSX download of the saved snapshot |
| `GET /api/v2/documents` | optional `cursor`, `issueCursor` | `{ documents: DocumentSummary[], pagination: PageMetadata, importIssues: ImportIssues }` |
| `POST /api/v2/documents` | multipart field `files`, one PDF; optional `processing=auto\|deferred` | `ImportReceipt`, HTTP 202 |
| `GET /api/v2/documents/:id/original` | — | authenticated private original PDF |
| `POST /api/v2/documents/:id/retry` | optional `processing=auto\|deferred` | `ImportReceipt` for a retryable task, HTTP 202 |

Both document POST routes accept exactly one optional `processing` query value. Omission or `processing=auto` returns the ordinary HTTP 202 `ImportReceipt` and schedules a bounded worker callback targeting only the server-returned `documentId`, including an existing document returned by duplicate upload. `processing=deferred` performs the same authenticated enqueue/retry and returns the same receipt but registers no worker callback and starts no extraction from that request. Empty, repeated or unsupported values return authenticated HTTP 422 `invalid_processing_mode` before upload storage, enqueue or retry mutation. Authentication, membership, same-origin protection, file limits and retry eligibility remain required. The browser omits the parameter. Model, provider transport and arbitrary document selections are server/operator options, never HTTP inputs.

Deferred enqueue is not a queue reservation: another authorized drain can claim the document. A supervised operator must prevent competing cron, manual, callback and local drains before running a selected batch. Cloud HTTP receipts prove durable enqueue; a local worker can then read the cloud private original and persist results to the same cloud database. Report that worker location accurately.

`DocumentSummary` contains `id`, `filename`, `status`, `issues`, `createdAt`, and a public task summary with `status`, `attempts`, and `lastErrorCode`. It can include invoice counts/statuses but never a storage locator or the raw extraction. The import implementation exports its exact type for the interface. `PageMetadata` is `{ total: number, start: number, nextCursor: string | null }`; `start` is the one-based position of the first returned item, or zero for an empty page. `ImportIssues` is `{ items: ImportIssue[], total: number, start: number, nextCursor: string | null }`, where each item has `kind: "archive" | "gmail"`, `sourceId`, a safe error `code`, and optional archive byte `offset`. It exposes failures without a PDF (malformed archive messages or missing attachments). Documents and issues are independently paginated, each at most 50 items. Follow `pagination.nextCursor` as `cursor` for older documents, and `importIssues.nextCursor` as `issueCursor` for more failures; null means the end. Omitting a cursor returns that list’s first page. Documents sort by creation time then ID descending. Issues sort by parent creation time descending, then source kind, parent ID and issue ordinal ascending. Cursors are opaque, validated against tenant-owned parent records, and never grant access; malformed or foreign cursors return HTTP 400 `invalid_cursor` without records. All responses are private and uncached. Totals and positions reflect each query’s current database snapshot and may change while collection continues or failures recover. Navigation remains tied to the cursor; refresh preserves both current cursors, and first-page navigation reveals newer arrivals. Clients retain only current-page rows, with independent cursor histories for previous navigation. Source IDs are opaque checkpoint/message IDs; private paths and Gmail message IDs are never returned. These types are exported by `lib/imports-v2`.

The existing `/api/mailboxes` connection, Google connect/callback, and disconnect routes preserve OAuth behavior. Manual `/api/mailboxes/:id/sync` and `/api/cron/mailboxes` dispatch V2 collection and bounded task processing. Their public status comes from V2 checkpoints and task progress. The cron remains `0 3 * * *`; bulk initial history is drained by the resumable local command.

Services are grouped under `lib/pricing-v2` (pure assessment/selection), `lib/imports-v2` (durable collection/processing), and `lib/inventory-v2` (tenant-scoped mercuriale, inventory, immutable export). `lib/extraction-v2/index.ts` exports `extractInvoices`. `assessInvoice(invoice, identity?)` accepts a trusted server identity as its second argument; absent identity means indeterminate.

Stored `ExtractedInvoice` values may include server-owned `reviewFindings` (`code`, `message`, optional `lineId` and `evidence`, `blocksInvoice`, and `scope: "eligibility" | "financial"`). `issues` retains provider observations verbatim. Assessment refreshes the finding snapshot from the current invoice and trusted identity; older invoices without this field remain valid. The provider response contract excludes `reviewFindings`.

The private extraction JSON may also retain `nativePartySource`, `nativePartyObservation` and `nativePartyReviewRequested`. These are server-owned source/provenance and inspection-obligation fields. They are excluded from the financial provider schema and public document summaries; assessment verifies the catalog and recomputes support from the current invoice and trusted server identity. The selector returns region IDs and judgments, never replacement source text, geometry or financial fields.

Duplicate invoice versions compare only business observations (`kind`, parties, number/date/currency, lines, charges and totals); `apps/app/lib/imports-v2/fingerprint.ts` excludes source catalogs, model-run hashes/timestamps, inspection obligations and audit findings from the fingerprint. The private extracted record still retains those fields.

UI mutations run through a serialized save queue. A conflict leaves the unsaved user edit visible and requires an explicit reload/reapplication; it must not overwrite a newer revision automatically. Exports are requested only after pending saves settle.
