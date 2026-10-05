# Native Party Selection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recover source-supported buyer/issuer identities without regenerating PDF text, then pass unchanged observations through the real price assessment.

**Architecture:** Retain bounded PDF geometry and build complete immutable regions. A DeepSeek selector assigns source IDs while code checks exact source membership, complete buyer/issuer identities and existing financial constraints. The supported native route replaces one visual review request; other routes remain available for unsupported input.

**Tech Stack:** Node 22, pnpm 10.31.0, TypeScript, PDF.js, Zod, Vitest, existing OpenCode Go transport patterns.

**Spec:** `docs/superpowers/specs/2026-09-30-native-party-selection.md`

## Global Constraints

- Use `deepseek-v4.1-flash`, `thinking: { type: "enabled" }`, `reasoning_effort: "max"`; no Kimi fallback.
- Whole source membership is deterministic; role/visibility judgments remain model judgments and must be reported honestly.
- Only user-confirmed restaurant identities; an explicitly labelled attention contact is allowed. Personal, unmarked coaddressee, CFB, conflicting and unknown buyers withhold prices.
- Never mutate financial observations/provider issues to obtain admission. Never populate native provenance from model text.
- Contracts are shared through `apps/mercurial/lib/contracts.ts`; provider schemas omit all server-owned additions.
- Preserve PDF limits, source ownership, recovery conflicts, sticky review obligations, deadlines and refusal suspension.
- No real provider calls, fresh holdout reads, business-database writes, deployment or push by implementers/reviewers. Root owns the separately bounded diagnostic and release.
- Real documents, images, model captures and private reports stay in ignored paths. No new dependencies, vendor templates or hard-coded private source coordinates.

## Review Focus

- An adjacent personal name must remain in a whole buyer region or be accounted for as a competing region; source grouping and gate tests cover both.
- Mixed raster/native content can contradict native identity; the selector must report uncertainty and assessment must honor it (semantic accuracy requires later measurement).
- A well-formed foreign/stale catalog or response must not establish current invoice ownership; task 2 tests snapshot/image/page/anchor binding.
- Different supplier address formatting must not change a valid source-based decision; source name/tax contradictions must still fail.
- Valid party evidence cannot erase financial uncertainty or a prior party conflict; task 2 exercises the actual extraction-to-assessment path.

## Task 1: Bounded PDF geometry and whole-region catalog

**Files:** Modify `apps/mercurial/lib/extraction-v2/pdf.ts`, `worker-source.ts`, `contracts.ts`; create `native-party-catalog.ts` and `native-party-catalog.test.ts`; extend reader tests only where behavior changes.

**Interfaces:**
- Extend `PdfPage` with optional `nativeLayout` using the already reviewed held geometry structure: version/sourceHash/page/viewBox/rotation/viewport/hasRaster and ordered original text items with source index, str, transform, width, height, dir, hasEOL. Add bounded fontName and corresponding PDF.js ascent/descent/vertical styles for font-metric adjacency; missing/unsupported metrics cannot silently become positive geometry.
- Export shared `NativePartyCatalog` and its strict Zod schema through `contracts.ts`. It contains version 1, sourceHash, page, nativeText, nativeLayout, deterministic regions, residual item IDs, complete source-wide baseline rows and catalogHash. Regions have ID, ordered whole rows with exact text/item IDs, viewport bounds and whether positive identity geometry is supported. Baseline rows link separated label/value fragments without merging their region ownership. Do not store image bytes in this contract.
- Export `buildNativePartyCatalog(page: PdfPage, sourceHash: string): NativePartyCatalog | null` and `verifyNativePartyCatalog(catalog: NativePartyCatalog): boolean` from `native-party-catalog.ts`. Verification rebuilds from preserved layout/nativeText and checks canonical membership and hash. `null` means unsupported before inspection, never a partial positive.
- Limits: reuse held reader bounds (10,000 native items/document, 2 MiB serialized layout/document) alongside current PDF limits; first selector catalog additionally caps a page at 2,000 items, 8,192 native characters, 128 regions and 300,000 serialized bytes. Over-limit pages use the existing route.

- [ ] **Step 1: Add failing reader/catalog tests.** A synthetic single-page invoice has separate left supplier header, right complete restaurant/explicit-attention/address block, merchandise body, shipping and native legal footer. Assert exact source rows, whole buyer/footer regions, every blank/nonblank item accounted for and stable results when input arrays are permuted without changing source indices. Assert adjacent unmarked person and inline personal suffix remain visible, split attention runs join, side-by-side parties stay separate, and foreign hash/page, missing item, malformed Unicode, bad geometry and over-limit input cannot produce a verified positive catalog.
- [ ] **Step 2: Run the focused files under Node 22 before implementation; preserve expected failing output in the task report.**
- [ ] **Step 3: Retain the held reader geometry transport without its table interpreter.** Source reference is commit `18c64b1a38ad25beee6bfdf2b06e169673522e97`; inspect the PDF/worker diff rather than cherry-picking the whole commit. Put shared source/layout schemas where `contracts.ts` can export them without a runtime dependency on the PDF worker. Implement the exact baseline/component rules in the spec. Preserve whitespace/punctuation from source runs; inserted layout separators are deterministic. Keep all residual items and whole components, reject ambiguous source coverage. Do not claim font boxes prove visibility.
- [ ] **Step 4: Run focused tests and typecheck.** The synthetic reader-to-catalog integration must pass. Root separately probes the informed original; private values must not enter fixtures.
- [ ] **Step 5: Self-review, commit only task files and write report including RED/GREEN commands/output, interfaces, supported/unsupported classes and concerns.**

## Task 2: Native selector, source gate and real pipeline integration

**Files:** Add `native-party-provider.ts`, `native-party-billing.ts` and focused tests; modify `contracts.ts`, `response-schema.ts`, `index.ts`, `billing-support.ts`, and source predicate exports in `visual-billing.ts` as needed. Keep existing visual behavior unchanged. Update operations/API documentation for private provenance only.

**Interfaces:**
- Consume task 1 catalog builder/verifier and type.
- Shared strict `NativePartySelection` has complete `assignments: { regionId, role }[]`, `billingRegionId`, `issuerLegalRegionIds`, `invoiceAnchorRegionIds`, judgments (`recipientRole`, `legalIssuerRelation`, `nativeRemainder`, `imageNativeAgreement`, `nonNativeContent`) and bounded conflict/issue arrays. Roles distinguish billing, legal issuer/header, shipping, payment, contact, bounded administrative (complete labelled payment/tracking/contact fields), invoice metadata, merchandise, totals, other-party and unknown. Use fixed enums, IDs and judgments; no provider-generated source text/boxes/financial fields.
- Shared `NativePartyObservation` contains version 1, provenance `native-anchored-model-role`, sourceHash, catalogHash, imageHash, requestHash, responseHash, model, observedAt, documentId, invoiceId, page, complete and parsed selection. The provider attaches request/response/source/image hashes from actual bytes, never from response content.
- Add optional server-owned `nativePartySource: NativePartyCatalog`, `nativePartyObservation`, and `nativePartyReviewRequested: true` to `ExtractedInvoice`; omit all three from provider schemas and recovery projections. Persist private extraction JSON, with no public DTO enlargement.
- Export `inferNativePartySelection(page: PdfPage, catalog: NativePartyCatalog, options: { documentId, invoiceId, observedNumber?, apiKey?, fetch?, signal?, timeoutMs? }): Promise<NativePartyObservation>`; use existing provider limits/error conventions and a 120,000 ms maximum inside extraction's existing total deadline.
- Export `nativePartyCorroboration(invoice: ExtractedInvoice, identity: AssessmentIdentity): { supported: boolean; reasons: string[]; identityVersion?: string }`. Assessment recomputes it, never trusts a persisted positive result.
- Export `canInspectNativePartyCatalog(catalog: NativePartyCatalog): boolean` for the pre-dispatch structural check. Complete catalog verification is required. Blank residuals and one spatially coherent complete single-page counter may be consumed; any other nonblank residual makes this first native route unsupported before a request. Reuse this check in corroboration.
- Add optional `inferNativeParties` dependency to `ExtractionDependencies` with the same page/catalog/locator boundary; tests may inject responses but production defaults to the real native adapter.

- [ ] **Step 1: Add failing end-to-end synthetic tests.** Use the real PDF reader/catalog with a deterministic provider double returning IDs. A complete native buyer/explicit-attention/legal-footer invoice must yield actual ready prices using unchanged financial fields. Assert financial `seller.address` inline/comma/country vs separate-line formatting does not change the source decision, and missing financial address is not the source authority. Verify one financial call plus one native selector, no visual panel/financial re-read for billing-only input.
- [ ] **Step 2: Add refusal/control tests.** Reject unmarked personal/CFB/composite buyer, adjacent competing recipient outside selected region, shipping-only buyer, payment beneficiary masquerading as issuer, missing/conflicting legal IDs, foreign/duplicate/missing IDs, stale source/image/catalog/page, wrong invoice anchor/date, unknown/non-native conflicts and image disagreement. Whole buyer and payment checks ignore model tags. Merchandise/totals tags need a source-established table/amount scope; an unrelated header/footer cannot hide there. Do not invent a test asserting deterministic pixel interpretation.
- [ ] **Step 3: Add transport and preservation tests.** Assert exact DeepSeek Max request settings and absence of trusted buyer hints/old parties. Test bounded streaming, malformed/truncated JSON, unknown schema fields, non-OK statuses, abort/deadline and model mismatch. Test native obligation survives invalid responses/serialization and cannot fall through to old billing, raw financial/line issues still block prices, earlier source conflicts remain, and stored review findings cannot change admission. Existing unsupported/scanned/multipage paths must still use their current route.
- [ ] **Step 4: Run focused tests RED, then implement.** Restrict initial routing to one-page/one-purchase/billing-only candidates with a verified catalog; select before dispatch and replace the existing party request. Supply a complete compact catalog projection (all region rows/text/bounds, shared-baseline links, all nonblank residuals and catalog hash) with the original full-page image; do not duplicate raw geometry/font arrays. Use source role/whole-recipient/legal-ID/payment predicates; extract shared pure helpers instead of copying whole validators. Complete shared-baseline fields can link separate payment/contact/administrative label and value regions, while table and totals scopes can span column regions; no unknown residue may be discarded. Independently derive the full issuer name/postal/legal record from whole source rows, including complete inline fields, not financial address. A separate raster brand supplies no positive legal fields. Require exhaustive region assignment and explicit semantic judgments. Do not write a second general invoice parser or supplier-specific exceptions.
- [ ] **Step 5: Run focused tests GREEN, full non-database suite once, and typecheck.** Include meaningful unchanged visual, financial-recovery, role-conflict, service-only and deadline coverage. Refresh Graft after the completed changes.
- [ ] **Step 6: Self-review, commit only task files and write report with RED/GREEN evidence and residual semantic limitations.**

## Task 3: Independent review, bounded diagnostic and publication

**Owner:** Root, with a fresh whole-change reviewer; no new implementation worker for routine release commands.

- [ ] **Step 1: Review each task diff against its brief before accepting dependent changes.** Resolve findings through the author and a scoped rereview; preserve private reports and historical failures.
- [ ] **Step 2: Probe the already-informed original offline through actual reader/catalog and source gate.** A manually authored selection is a structural feasibility test only. Confirm the real buyer/footer stay whole and financial fields are unchanged. Freeze diagnostic source SHA, source/image/catalog hashes, saved financial request/response hashes and one-call budget before network use.
- [ ] **Step 3: Make at most one new native-selector diagnostic call after reviewed offline success.** No retry, no new visual-prompt tuning, no key cycling. Exact-match replay the saved financial request if compatible; independently inspect unchanged observations and actual ready prices. Preserve first result even on failure. This remains an informed hybrid diagnostic, not independent qualification.
- [ ] **Step 4: Run `pnpm mercurial:test:v2:database`, `pnpm mercurial:typecheck`, `pnpm mercurial:build` with the existing synthetic CI environment, and `pnpm mercurial:verify:deployment` on the final candidate.** Expected: all tests pass, migrations preserve legacy state, production build and PDF/native packaging pass. Do not repeat broad gates without code changes or a specific unresolved concern.
- [ ] **Step 5: Publish the verified clean tree using sanitized `git commit-tree` with the current public release as parent; privacy-scan tracked content and private credentials before a normal non-force push.** Verify CI on the exact published SHA. State source/Preview differences explicitly; do not claim real corpus or David acceptance from this patch.
