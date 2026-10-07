# Mercurial invoice screening

The private `POST /screen` endpoint uses the Workers AI binding to call only
[`@cf/cloudflare/clef`](https://developers.cloudflare.com/workers-ai/models/clef/).
It returns document type, configured restaurant billing role, readability,
per-option probabilities and reported token counts. It supplies no extracted
lines, prices, source text or automatic admission decision. These classifications
are private screening observations; the app's financial extraction and evidence
assessment remain authoritative.

The complete Worker is `index.mjs`. The application reuses its wire validators
through `index.d.mts`. It accepts every page of a document as an embedded JPEG;
the count must match the complete ordered page sequence. A document exceeding
four pages is rejected. The current [model input schema](https://developers.cloudflare.com/workers-ai/models/clef/schema-input.json)
also limits each image to 4 MiB and 16 megapixels, total decoded images to 8 MiB,
and the inference body to 13 MiB. Both wire and reconstructed model bodies are
bounded. External image URLs and caller-supplied instructions are rejected.

The fixed three questions compare the complete pages against the app's
server-configured buyer names and tax identifiers. Returned [model answers](https://developers.cloudflare.com/workers-ai/models/clef/schema-output.json)
are validated and copied through a fixed allowlist. The Worker makes one model
call, has a twelve-second body/inference response deadline, stores no documents,
and emits no logs. The Workers AI binding does not expose an inference abort
method; an already-started model call may finish after the response deadline.
`GET /health` returns only `{ "ok": true }`. Other paths, query strings, methods
and unauthenticated requests cannot start inference. Responses use `no-store`.

`infra/src/mercurial-screening.ts` manages the protected Worker and its protected
workers.dev endpoint with AI and `secret_text` bindings. Optional Pulumi settings
are `mercurialScreening.enabled`, the existing account's `workersDevSubdomain`,
and secret `mercurialClefKey`. The Worker name is fixed to
`lpst-mercurial-invoice-screening`; preview URLs, Logpush, persisted logs and
traces are disabled. Pulumi does not create or change the account subdomain.

The application enables screening only with both `MERCURIAL_CLEF_URL` (the exact
managed workers.dev `/screen` endpoint) and `MERCURIAL_CLEF_KEY` (the same shared
secret). Omit both settings to retain financial extraction alone. Explicit empty
or partial settings fail validation. The server sends one request with a
fifteen-second deadline, rejects redirects, and bounds the response to 64 KiB.
Keys must contain 32–256 URL-safe letters, digits, underscores or hyphens.

The application screens complete PDFs of up to four pages. PDFs with five to
sixteen pages bypass Clef and send every page through ordinary extraction;
no prefix classification is recorded. The PDF reader's complete-document
limits remain permanent, visible import failures, including PDFs over sixteen
pages. Clef transport, response and image-limit failures still stop a request
that selected screening.

`apps/mercurial/lib/extraction/clef-skip.ts` owns a narrow classification-only
completion rule. A complete, source-bound `other` / `readable` receipt must
agree with native text on every page: either the closed gift-voucher layout
(number, validity, giver, voucher/reservation terms and contact footer), or
explicit native publicity with promotional designation, offer dates and
non-contractual terms. Voucher logos may accompany the native layout; raster
marketing content retains ordinary extraction. Unknown voucher fields,
possible invoice/billing/payment text, mixed documents, absent or oversized
native text and uncertain/unreadable classifications also retain it. Confidence
alone never skips inference. A skipped document retains all native page text
and its private Clef receipt, with null financial and party fields; it supplies
no prices or buyer proof. Services-only invoices follow ordinary extraction.

Run synthetic Worker tests with:

```sh
pnpm exec vitest run --config services/mercurial/invoice-screening/vitest.config.mts
```

The app's `lib/extraction/clef.test.ts` exercises the actual Worker/client protocol
using synthetic input and an isolated AI binding. Infrastructure tests use
offline Pulumi mocks. These tests make no provider requests and establish no
live classification threshold, multi-page model qualification or price admission.
