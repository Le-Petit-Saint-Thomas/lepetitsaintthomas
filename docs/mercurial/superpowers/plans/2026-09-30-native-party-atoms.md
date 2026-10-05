# Native Party Atoms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the existing native selector represent mixed invoice-heading/seller/table components while preserving complete buyer proof and independent financial admission.

**Architecture:** Project immutable atoms from existing catalog v1 rows. Add a separately versioned source-only selector and atom validator, retain v1 persisted observations, and connect the new selector to existing bounded recovery. No source catalog, database or financial calculation is redesigned.

**Tech Stack:** TypeScript, Zod 4, PDF.js/unpdf, Vitest, Node 22, pnpm 10.31.0.

**Spec:** `docs/superpowers/specs/2026-09-30-native-party-atoms-design.md`.

**Financial request follow-up spec:** `docs/superpowers/specs/2026-09-30-quantity-null-request-contract.md` binds Task 4 only. Tasks 1–3 retain their existing native-source scope.

## Global Constraints

- Catalog v1 grouping, hashes, literal rows, item IDs and bounds remain unchanged.
- Buyer is one complete configured parent region; explicit attention/contact is allowed; unmarked coaddressees are not.
- Model stays `deepseek-v4.1-flash`, enabled thinking, Max effort; no Kimi, fallback, extra selector or hidden retry.
- Native v2 request is source-only: no observedNumber/date, financial parties, prior roles or trusted configuration.
- Any unknown/other_party assignment, unresolved semantic judgment, issue or unsupported context vetoes native admission.
- Keep existing full-source/image/document/invoice/page bindings and sticky inspection failure obligations.
- Missing quantity/unit, uncertain HT/price basis, provider issues and failed reconciliation remain financial decisions.
- Test only synthetic documents; no private originals, captures, names, references, holdout, credentials or provider calls.
- Root owns integration and release; implementers work in the attached extraction worktree and do not deploy or push its ancestry.

## Review Focus

- A seller and invoice anchor share a parent: complete atoms support distinct roles without forcing every sibling through issuer grammar. Task 1/2 real-reader positive.
- A coaddressee falls just outside the buyer component: same-baseline and 1.5-glyph adjacency boundaries still inspect it. Task 2 envelope negatives.
- A numbered/legal-looking payment field is tagged merchandise: complete-source marker and beneficiary checks still veto it. Task 2 context negatives.
- Financial reread corrects parties/frame: only final observations supported by selected source pass; changed IDs/pages retain inspection obligations. Task 3 recovery tests.
- Persisted v1 or failed v2 selector is loaded again: no schema reinterpretation, silent fallback, conflict erasure or financial price manufacture. Tasks 1–3 compatibility tests.

---

### Task 1: Immutable atoms and versioned contracts

**Files:**
- Create: `apps/mercurial/lib/extraction-v2/native-party-atoms.ts`
- Create: `apps/mercurial/lib/extraction-v2/native-party-atoms.test.ts`
- Create: `apps/mercurial/lib/testing/native-party-pdf.ts`
- Modify: `apps/mercurial/lib/contracts.ts` (new named v2 schemas/types only)
- Test existing: `apps/mercurial/lib/extraction-v2/native-party-catalog.test.ts`

**Interfaces:**
- Consumes `NativePartyCatalog` v1, `verifyNativePartyCatalog(catalog)` and actual `readPdf` output.
- Produces `nativePartyAtoms(catalog: NativePartyCatalog): NativePartyAtom[] | null`, with atomId, parentRegionId, baselineId, exact text, ordered itemIds and bounds as specified.
- Produces `nativePartySelectionV2Schema`, `nativePartyObservationV2Schema`, `nativePartyObservationAnySchema` (strict outer-version union), and separately named `NativePartySelectionV2`, `NativePartyObservationV2`, `NativePartyObservationAny` types. Existing v1 schema/type exports and extraction field remain unchanged until Task 2.
- Produces synthetic-only `nativePartyPdf(options?: NativePartyPdfOptions): Buffer`. Export `NativePartyPdfOptions` with optional `replacements: Record<string, string>` (whole literal replacement), `additions: Array<{ text: string; x: number; y: number }>` (PDF coordinates), `glyphSize: number` and `bodyGap: number`. Defaults use 10-point glyphs and a 14-point body gap; synthetic names/addresses only. These options alter printed literals/placement, never a reader catalog. Use real font resources/xref and independent positioned text objects.

- [ ] Write RED tests through real `readPdf`: a synthetic invoice heading/date, seller mark and distinct table-header fragments reconnect into one parent; `nativePartyAtoms` exposes their distinct existing row IDs while preserving the catalog/hash. A complete separate buyer and compound legal/payment footer remain in the source. Assert every owned item belongs to exactly one atom, exact baseline association, no mutated catalog and schema/persistence round-trip.
- [ ] Add negative tests for altered atom source text/items/bounds/parent/baseline, duplicate IDs and nonpositive/ambiguous geometry. Canonical invalid catalog returns null; do not accept a manually repaired catalog. A projection never drops residual inventory; test unsupported nonblank residual text through existing `canInspectNativePartyCatalog` (ordinary supported page counters retain their existing policy). Test shuffled input through canonical reader/catalog construction, not guessed ID parsing.
- [ ] Run `PATH=/opt/homebrew/opt/node@22/bin:$PATH pnpm --filter @lpst/mercurial exec vitest run lib/extraction-v2/native-party-atoms.test.ts`; save actual RED output privately. Confirm assertion/import failures arise from missing feature, not malformed synthetic PDF.
- [ ] Implement the deterministic verified row projection and v2 schemas. V2 selection has version 2, exhaustive atom assignments (max 2000), whole billingRegionId, nonempty unique issuerNameAddressAtomIds/issuerLegalAtomIds/invoiceAnchorAtomIds, table header/body/totals baseline IDs and the existing semantic judgments/conflicts/issues. V2 observation retains all existing binding fields with version 2. Reject extras and unsupported versions; do not widen the old exported v1 type.
- [ ] Run the new suite plus `native-party-catalog.test.ts` and `native-party-provider.test.ts`; verify GREEN and v1 serialized compatibility. Commit the focused deliverable and report SHA, RED/GREEN receipts and limitations to root. Do not publish it before Tasks 2/3 connect its consumer.

### Task 2: Atom corroboration with complete contextual proof

**Files:**
- Create: `apps/mercurial/lib/extraction-v2/native-party-atom-billing.ts`
- Create: `apps/mercurial/lib/extraction-v2/native-party-atom-billing.test.ts`
- Modify: `apps/mercurial/lib/extraction-v2/native-party-billing.ts` (union parsing/version dispatch only)
- Modify: `apps/mercurial/lib/contracts.ts` (native observation extraction field consumes Any union)
- Reuse: Task 1 synthetic source builder and atoms

**Interfaces:**
- Consumes Task 1 projection/selection, `ExtractedInvoice`, `BuyerPostalIdentity`, existing whole buyer/legal/frame functions.
- Produces `nativePartyAtomAssignmentsSupported(catalog: NativePartyCatalog, selection: NativePartySelectionV2, invoice: ExtractedInvoice, record: BuyerPostalIdentity): boolean`.
- `nativePartyCorroboration(invoice, identity)` retains its existing result shape and common binding/semantic checks, dispatching v1 selection to unchanged legacy validation and v2 to the new function.

- [ ] Write RED using the actual Task 1 reader/catalog positive: exhaustive atom assignment permits distinct invoice anchor/seller/header roles in one parent, whole buyer matches configuration, separate source name/address and full legal footer identify the same issuer, and ordinary assessment admits a sound 2 kg/20 HT line at 10/kg. Show the legacy region contract cannot express that same fused source; never hand-separate its catalog.
- [ ] Add adversarial source tests: buyer snippet omission; unmarked same-line or neighboring person/company; split side-by-side recipient; 1.5-glyph context boundary; conflicting buyer IDs; complete labelled attention positive; footer-only IDs; beneficiary used as issuer; unknown/other_party role; conflicting/malformed SIRET/VAT/R.C.S.; unknown company/person suffix; invoice-number/date conflict. Test all-positive role tags cannot conceal deterministic source conflicts, and unresolved image/remainder/issuer judgments veto otherwise plausible syntax.
- [ ] Add complete-baseline table tests: trailing tax codes and one-decimal values remain representable; single body row occupying two columns works; gaps at/beyond three glyph heights, half-glyph column tolerances, missing/duplicate atoms or baselines, skipped intervening recipient/payment/legal rows, mixed totals/recipient baselines and unsegmented columns abstain. Totals need not share merchandise column positions. Party proof does not parse amounts or blank values.
- [ ] Add finite ancillary positives/negatives from the spec: empty Fax; full bank-name+IBAN/BIC with a bank heading or both explicit credential labels; complete contact/order/client/delivery references; full capital/legal clauses; bounded late-interest/recovery-fee instructions; name-free acknowledgments. Credentials establish account-field scope, never bank identity or issuer facts. Pair the heading-free bank positive with unknown person/company beside identical credentials under unresolved/beneficiary judgment; the latter abstains. Joining is limited to one baseline or adjacent same-role atoms in one parent within 1.5 glyph heights. Unknown suffix, second person/company, beneficiary/factoring, unrelated legal ID or arbitrary administrative prose abstains. No arbitrary name-bearing remainder is allowed.
- [ ] Run focused RED, implement minimal whole-field/context consumers and version dispatch, then GREEN. Ownership belongs to atoms; parent/baseline context is inspected, not required to pass the same grammar. Seller relation covers all selected name/address/legal groups. Apply complete-source contradiction checks to every role and keep independent whole-page semantic obligations.
- [ ] Verify ordinary assessment negatives: missing unit retains null price; unsupported NET/HT/basis and arithmetic contradictions remain blocked; provider issue strings remain unchanged/global; foreign/personal buyer remains excluded. Preserve all existing v1 outcomes and extraction serialization. Run `native-party-atom-billing.test.ts`, `native-party-atoms.test.ts`, `native-party-pipeline.test.ts` and existing pricing regressions. Commit and obtain independent task review before Task 3.

### Task 3: Source-only provider and bounded mixed recovery

**Files:**
- Create: `apps/mercurial/lib/extraction-v2/native-party-atom-provider.ts`
- Create: `apps/mercurial/lib/extraction-v2/native-party-atom-provider.test.ts`
- Modify: `apps/mercurial/lib/extraction-v2/index.ts`
- Modify/test: `apps/mercurial/lib/extraction-v2/native-party-pipeline.test.ts`
- Test existing: `apps/mercurial/lib/extraction-v2/index.test.ts`, native/visual/role provider deadline and privacy tests
- Update concise durable note: `AGENTS.md`

**Interfaces:**
- Produces `inferNativePartyAtomSelection(page: PdfPage, catalog: NativePartyCatalog, options: { documentId: string; invoiceId: string; apiKey?: string; fetch?: typeof fetch; signal?: AbortSignal; timeoutMs?: number }): Promise<NativePartyObservationV2>`.
- Keep legacy `inferNativePartySelection` and its tests compatible. The app production default uses the v2 function; the existing injected native inference boundary may return either strict observation version for compatibility tests.
- Consumes final recovered invoices after existing identity/role conflict preservation; source-only observations never rewrite them.

- [ ] Write RED through captured fake fetch: exact full source/image projection with stable atom IDs and parent/baseline/residual context; v2 envelope parsing/binding; sentinel observedNumber/financial names/trusted aliases/runtime-extra fields absent. No secret or raw observation may enter public output/logs. Test invalid IDs/selection, source drift, malformed/truncated/incomplete/refused response, body cap, model mismatch and abort/cancellation.
- [ ] Implement the source-only v2 request and strict server-generated observation. Retain Flash enabled-Max JSON profile, existing 120000 ms selector deadline, 24000 token cap, 350000-byte response/240000-byte content caps, current request limit and session/user-agent behavior. Any transport sharing with v1 must preserve its existing requests/receipts; no SDK default retries.
- [ ] Write RED mixed-recovery integration using actual synthetic reader/catalog and mocked financial/native transport only. For one exclusive purchase page with valid native geometry, exactly one selector replaces the visual party request while the existing financial/role recovery runs. Billing-only needs no unnecessary financial call. Attach native results to final invoices, not `before`; preserve existing role/financial merge authority and common remaining deadline.
- [ ] Add final-state tests: corrected observed frame/party agreeing with complete selected source may pass; disagreement with selected source cannot; changed document/invoice/page/source or split/reassigned pages keeps required inspection unresolved; native timeout/malformed/semantic failure cannot fall through to visual/ordinary proof; financial-only corrections preserve raw rows; earlier source-role conflicts cannot be cleared by an ordinary financial reread. Round-trip each result through the shared extraction schema before assessment.
- [ ] Implement native eligibility before dispatch for billing and mixed recovery, preserve unsupported-geometry visual routing before dispatch, and propagate nativePartyReviewRequested by requested ID OR inspected-page overlap. Retain unmatched/failed evidence privately; never retarget bindings or add another request. Recompute review from final observations and retain financial failures.
- [ ] Run focused GREEN and typecheck; commit and obtain task review. Root integrates before Task 4. Full candidate tests/review/release follow the connected change including Task 4; only root may prepare a sanitized public commit and Preview release. Synthetic success proves representability, not real extraction/model qualification; original stopped run and fresh holdout remain unchanged.

### Task 4: Coherent quantity-null financial request

**Files:**
- Modify: `apps/mercurial/lib/extraction-v2/provider.ts` (shared SYSTEM wording only)
- Modify/test: `apps/mercurial/lib/extraction-v2/provider.test.ts`
- Test/extend only meaningful gaps: `apps/mercurial/lib/extraction-v2/net-basis-fallback.test.ts`, `review-provenance.test.ts`, and existing pricing assessment tests
- Update concise durable note: `AGENTS.md`

**Interfaces:**
- Existing `inferWithDeepSeek` and canonical financial-review path remain unchanged; actual outgoing SYSTEM consumes the reviewed quantity-null contract above.
- No new wire fields, exported classifier, provider issue scope, financial proof or admission hook.

- [ ] Read the Task 4 specification. Capture real ordinary and canonical financial-review requests with fake fetch. Write genuine request-boundary RED for the absent quantity-null exception and conflicting unconditional issues directives; distinguish already-passing extraction/assessment characterizations. Preserve existing profile/schema/size tests without increasing their limits.
- [ ] Integrate concise shared SYSTEM wording: null-only for missing quantity/quantityUnit alone; preserve complete raw rows; additional/unclassified uncertainties and contradictions remain issues; no price/arithmetic/configuration-derived quantity. Qualify existing blanket issues clauses and preserve the optional-price-basis and review-finding provenance rules.
- [ ] Verify same rule delivery in both actual requests. Characterize null rows through inconclusive recovery and ordinary assessment; exact opaque returned/loaded issue strings still globally block prices, including strings resembling quantity review messages. No string filter, reassessment or recovery-policy change. Preserve HT/basis/arithmetic/ownership negatives and all null/raw fields.
- [ ] Run directly relevant provider/request and extraction/pricing suites under OS network denial. Commit the focused change with RED/GREEN receipts and limitations; obtain independent task review. Root then runs full disposable PostgreSQL tests, typecheck, build and deployment packaging once on the connected reviewed candidate, followed by whole-branch review and sanitized Preview release. No real invoice/model qualification is claimed from this prompt test.

## Execution and qualification rulings

The user explicitly selected autonomous Superpowers/subagent/TDD execution and defaults, so the reviewed written spec and this plan proceed without a repeated approval question. Root integrates sequential tasks, rules on ambiguities in this plan's SDD ledger, and stops only for a genuine action outside existing authorization.

This plan does not authorize another paid request or reinterpret the failed first measurement. Any informed live regression is separately frozen and reviewed after the complete source/recovery change. Remaining initial 39/117, independent corpus, real David inventory/export, operational scheduler and Production prerequisites retain their original scope.
