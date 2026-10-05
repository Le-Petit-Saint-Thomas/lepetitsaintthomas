# Native party selection over existing source atoms

## Purpose and status

Restore representation of a one-page native invoice whose connected regions combine invoice metadata, seller identity, table headings, legal identity and payment prose. Select existing whole source rows instead of allowing the model to rewrite text or draw boundaries. Prove the complete configured buyer and native legal issuer, inspect the complete page for competing parties, and preserve independent financial admission.

This is a design for review against V2 source `0700e58661a799d35e562bb225fa146102be2b53`. It changes the selector/validator contract, not the PDF reader, native layout or catalog algorithm. The prior native-selection spec remains authoritative for source inventory, privacy, transport limits and explicit image judgments except where this document replaces whole-component role selection and monetary-shaped party validators. The intended outcome remains reliable inventory prices and complete export; a successful party proof alone is not a price admission.

The informed offline audit found a structurally complete catalog but an incompatible role partition: an invoice anchor and a seller name may share one connected component, while the legal footer lacks a repeated seller name/address. All manual source diagnostics remain unqualified failures. This design uses no real invoice names, template coordinates or replacement references. Only synthetic fixtures qualify implementation behavior. Writing this document authorizes no provider, credential, database or holdout access. The design passed independent written review; implementation proceeds through the companion plan under the user's existing autonomous authorization. Review or synthetic success does not qualify a real extraction.

## Three approaches

| Approach | Benefit | Cost and limit |
|---|---|---|
| **Chosen: versioned atom selector over catalog v1; whole parent buyer** | Existing row IDs provide exact text, glyph membership and geometry. Mixed anchor/seller/footer becomes representable without changing any catalog hash. The strongest existing buyer boundary stays intact. | New selector and assessment branch. A buyer fused with unrelated text still abstains; no arbitrary buyer reconstruction. |
| Rebuild catalog regions into new semantic-sized blocks | A single selector interface might survive for some layouts. | Changes canonical grouping/hashes, makes frozen source incompatible and still cannot guarantee semantic boundaries. Requires a second source format without resolving whole-literal safety. Rejected. |
| Keep region selector and permit overlapping roles or row snippets inside selected regions | Small apparent schema change. | Overlapping positive scopes weaken ownership and invite snippet omission. Allowing seller text in an invoice anchor without a defined source atom contract obscures exact validation scope. Rejected. |

Global atomization of every buyer/administrative record is unnecessary for this first correction. Atom ownership is exhaustive, but context-sensitive validators decide which complete envelopes may support a fact. Universal classification of every invoice word is not the party-proof objective.

## Immutable source and derived atom view

Keep `NativePartyCatalog.version = 1`, its canonical payload/hash, regions, `baselineRows`, original `nativeLayout` and residual inventory unchanged. Do not regenerate a frozen catalog under a different algorithm or persist a manually repaired catalog. Current source authority remains `native-source.ts` and `native-party-catalog.ts`.

Add a pure `nativePartyAtoms(catalog)` projection after canonical catalog verification. One atom is exactly one existing `region.rows[]` entry:

```ts
type NativePartyAtom = {
  atomId: string;          // existing row.id, unchanged
  parentRegionId: string;
  baselineId: string;      // canonical matching baselineRows entry
  text: string;           // exact row.text
  itemIds: string[];       // exact ordered row.itemIds
  bounds: Bounds;         // exact row.bounds
};
```

Derive the baseline link by matching the row's ordered item IDs, exact text and bounds to exactly one baseline fragment with the same parent region. Do not trust a model-produced link or infer it by parsing an ID string. Preserve catalog region/row ordering. Reject duplicate atom IDs, missing/nonunique links, altered text/membership/geometry, nonpositive parent geometry or any mismatch with the canonical rebuild. The atom count is bounded by the current 2,000-item/page and catalog byte limits; cap v2 assignment arrays at 2,000 and keep existing request/response byte limits. A large projection may be unsupported even if its catalog is valid.

All owned glyph items appear once across atoms; all remaining items stay in the catalog residual inventory. Keep existing Unicode, overlap, rotation, nonhorizontal and residual-inspectability rules. Blanks and the already-supported complete page counter remain accounted for by the existing residual policy. Other nonblank residual text prevents positive native proof. The atom view is deterministic, server-owned and reconstructible; no new source hash or independent atom hash is necessary because catalog hash binds every atom. The provider request hash additionally binds its exact projection and contract version.

## Exact selector and observation interfaces

Preserve the existing v1 schemas and exported v1 types. Add explicitly named v2 schemas/types, then accept observations as a strict discriminated union by outer `version`. Persist in the existing private `nativePartyObservation` field; `nativePartySource` remains the v1 catalog and `nativePartyReviewRequested` remains the sticky inspection obligation.

```ts
type NativePartySelectionV2 = {
  version: 2;
  assignments: { atomId: string; role: NativePartyRole }[];
  billingRegionId: string;
  issuerNameAddressAtomIds: string[];
  issuerLegalAtomIds: string[];
  invoiceAnchorAtomIds: string[];
  table: {
    headerBaselineId: string;
    bodyBaselineIds: string[];
    totalsBaselineIds: string[];
  };
  judgments: ExistingNativePartyJudgments;
  conflicts: ExistingPanelIssues;
  issues: ExistingPanelIssues;
};
```

`NativePartyRole` retains the existing role vocabulary: billing, legal_issuer, issuer_header, shipping, payment, contact, administrative, invoice_metadata, merchandise, totals, other_party, unknown. This avoids expanding semantic tags to compensate for uncertain source. Atom arrays are unique, nonempty where positive evidence is required and bounded by the atom count; baseline arrays are unique and bounded by the baseline count. Shipping still uses complete parent-region context, not atom snippets. The v2 response may contain only this selection, not source text, bounds, IDs invented by the model or financial observations.

`NativePartyObservationV2` keeps all existing binding fields and uses outer `version: 2`, provenance `native-anchored-model-role`, `selection: NativePartySelectionV2`. It retains source/catalog/image/request/response hashes, model, observation timestamp, document/invoice/page locators and completeness. Unknown extra fields are invalid. The model stays `deepseek-v4.1-flash`, enabled thinking, Max effort and current bounded transport. The existing judgments remain explicit: recipient billing role, legal issuer same-party relation, complete native remainder, image/native agreement, and no relevant extra non-native text. Any unknown, conflict, unreadable relevant content, issue or incomplete response withholds corroboration.

The complete atom projection includes every atom, parent region membership/bounds, full shared baselines and residual inventory, alongside the full-page image. The v2 request is source-only: document/invoice/page/source locators and that source projection. It contains no observed number/date, buyer/seller values, financial interpretation, prior roles or trusted identity. Preserve the v1 request format separately. Native text is untrusted invoice data, never an instruction. The model selects IDs and makes semantic judgments; it does not establish canonical source ownership. The response envelope is exactly `{ complete, selection }`; observation bindings are generated by the server, not returned by the model.

Every atom receives exactly one role. Selected positive IDs must exist and match their roles: all children of the buyer parent are billing; name/address atoms are issuer_header; complete legal atoms are legal_issuer; anchor atoms are invoice_metadata. No extra billing, issuer_header or legal_issuer atoms may sit outside those selected scopes. Any unknown or other_party assignment vetoes v2 admission. Mixed-role content inside one atom stays indivisible and must be wholly consumed or abstain. The anchor/seller conflict disappears only when distinct existing atoms support the different roles. `nativeRemainder = accounted` independently means every scope has no unresolved competing recipient, issuer, coaddressee, beneficiary or identity-bearing suffix; assigning all IDs is insufficient.

Positive ownership belongs to selected complete atoms. Their parent and baseline siblings are inspected as context but consumed by their own validators; context inspection does not create overlapping ownership or require those siblings to pass the issuer grammar. The issuer relation judgment must connect all selected name, postal and legal groups, including unnamed address groups. Identifier-only footer text alone cannot establish that relation.

## Buyer: one complete parent record

The minimum practical interface retains `billingRegionId`. Resolve the original parent and run the existing whole configured recipient validation over **every** row, in source order. All its atoms must be billing. Require one exact configured name/postal record; match all printed buyer identifiers to its compatible configured identifiers and any financial buyer tax observation. Preserve the explicit labelled-attention exception. Do not accept an unmarked person/company, partial address, conflicting legal ID, mixed configured records or an extra suffix merely because the selected name/address matches.

Retain parent/baseline context beyond the chosen rows: inspect every full baseline intersecting the buyer's vertical envelope, and the immediately preceding/following baseline when its vertical gap is at most 1.5 times the maximum glyph height in the two scopes. Inspect all fragments on those baselines, including disjoint columns. A fragment adjacent to the buyer is not harmless solely because the gap created a separate region. Explicit complete shipping records or independently consumed issuer/metadata fields can close that context; unexplained continuation cannot. A gap larger than this neighborhood does not waive the whole-page semantic or deterministic contradiction scans. If the chosen parent itself mixes buyer and unrelated roles, v2 does not trim it into a successful record. Future multi-block buyer support needs a separate source-envelope design.

Every other occurrence of a configured buyer name/address or printed buyer legal ID must belong to a separately supported complete record or an explicitly bounded labelled reference/contact field. A bank beneficiary containing the buyer name is a payment conflict. Scattering an omitted coaddressee into metadata, table or administrative roles cannot change the complete recipient check.

## Issuer and invoice frame

Validate selected name/address atoms in their full parent context and complete baselines. Require a whole native seller name agreeing with the unchanged financial seller name, a source street/locality, at least one whole labelled SIREN/SIRET/French VAT legal identifier, and compatible business-number observations. Do not introduce general acronym aliases; literal native names use existing safe normalization. Address formatting in the financial response remains an observation, not a substitute or rewrite target.

Selected name/address atoms and selected whole legal-footer atoms may belong to different original components. Require the independent full-image `legalIssuerRelation = same_issuer` judgment linking them and deterministic identifier coherence. Payment-beneficiary/account information never supplies a missing seller name, postal field or legal identifier. Any financial seller tax ID must agree; a legal ID elsewhere on the page cannot be ignored because the model tags it as payment/table.

A compound legal atom remains indivisible. A bounded whole-row consumer may account for legal form/capital, R.C.S., SIRET, APE and VAT clauses separated by ordinary printed delimiters. It must consume the entire literal row, preserve source offsets internally for diagnostics, and reject unknown company/person/role/identifier suffixes, malformed clauses and incompatible repeats. R.C.S. business numbers must agree with the SIREN portion of SIRET/VAT where present; optional APE/capital are not identity substitutes. Delimiters do not license selecting only a convenient identifier substring. No supplier templates or actual names enter the parser.

Selected anchor atoms must contain the invoice heading/reference and labelled date matching the unchanged financial frame. Use the existing complete-frame disagreement scan over all native text to reject conflicting invoice references/dates. Permit common labelled field shapes such as an invoice-number marker without requiring every metadata atom to match a monetary or party grammar. Whole order/client/delivery-reference fields are bounded metadata consumers; explicit contact wording inside a complete order reference does not become buyer-name evidence. Unknown trailing names or extra frame/role assertions remain conflicts or abstentions. Geometry checks use actual selected anchor atom bounds, not the bottom of a fused parent that also contains a table heading.

## Table context without financial interpretation

Replace v2 calls to `sourceTable`, `sourceTotals` and region-role `scopedLines` with source-context validation. Keep v1 assessment behavior unchanged. The table selection lists existing complete baseline IDs: one header, an ordered contiguous body block and optional complete totals baselines following the body. Each baseline's full fragments must receive the appropriate merchandise/totals roles; no partial baseline may supply the table context. Every merchandise/totals atom must belong to this selected context. Do not pull an intervening payment, recipient or legal row into the block.

Server proof requires positive nonoverlapping geometry, a complete recognizable column header containing a description/reference concept and a quantity/price/amount concept, spatially aligned body columns beneath it, and any totals scope beneath the body. Header fragments define column intervals; expand their bounds by half the maximum glyph height of the header/body baseline, clipping at midpoints between adjacent columns. Associate body cells by the horizontal starts of their actual original native text runs; the printed heading's label width does not bound the full cell text. Each body baseline must occupy at least two distinct such columns through distinct nonoverlapping original runs; words inside one unsegmented run cannot invent columns. Unsupported or ambiguous alignment abstains, without nearest-column fallback for right-aligned values. Header-to-body and consecutive-body gaps are the empty vertical distances between actual ink envelopes, at most three times the maximum original glyph-item height of the two scopes in consistent viewport units; neither guessed baseline distances nor merged-row heights replace those measurements. Require a contiguous block of source baselines: an intervening non-table baseline cannot be skipped. This first version abstains for a single unsegmented header/body atom that cannot establish two columns. Totals need complete owned baselines below the body but need not align to merchandise columns. A genuinely mixed table/payment or totals/recipient baseline abstains. Geometry ambiguity, an orphan table fragment or a header that could belong to another document abstains; no invoice-specific coordinates are used.

Party corroboration does **not** require two-decimal monetary endings, a specific VAT-code position, parsing quantities/prices, matching totals, or inferring a missing blank amount. Numeric formatting and arithmetic remain under financial assessment. Columnar totals may contain separately printed labels/values and mixed decimal precision while being completely owned as source context. A table role is not a safe harbor for a recipient/company/legal-ID/payment marker; all baseline text still participates in whole-source contradiction checks and independent image/native/remainder judgment. A person-like product description is a semantic ambiguity, not something a generic regex can deterministically resolve. Abstain when the role cannot be distinguished confidently.

When totals baselines are selected, they continue consecutively immediately after the last body baseline in canonical source order. No separately consumed recipient, payment, legal or ancillary baseline may be skipped between body and totals or within totals. This adds no glyph-gap limit for totals and no merchandise-column alignment requirement. An empty totals selection cannot account for atoms assigned a totals role.

## Ancillary full text and contradiction proof

Do not add an unrestricted neutral/other remainder or accept tags alone. Exhaustive ownership establishes what was inspected; it does not establish who a row describes. Run the same deterministic contradiction checks over **all** atom text and complete parent/baseline envelopes, including selected identity, tables and ancillary scopes. Check party-role/recipient/contact markers, personal-title suffixes, configured names/addresses, complete and malformed legal-ID markers, beneficiary/factoring qualifiers and conflicting frame observations. A flagged field must resolve through its complete contextual consumer or abstain; no positive substring can cancel its surrounding conflict. Bare orphan company/person-like content is not consumed as harmless prose.

Allow a small source-backed first class of complete ancillary fields, evaluated by the server rather than a new model tag:

- Complete explicitly labelled telephone/email/contact fields, including exactly empty optional Fax. A blank field contributes no positive identity; a following value cannot be borrowed across unrelated rows. Split label/value fields may be joined only through their existing full shared baseline.
- Complete bounded bank/account rows with a bank-name value and labelled IBAN/BIC fields. An explicit bank heading establishes the field envelope; alternatively, both labelled IBAN and BIC on that complete same-baseline/parent scope establish account-field context. The credentials do not establish that the adjacent name is a bank: the independent full-image/remainder judgment must distinguish bank context from account-holder, beneficiary or other-party context; ambiguous ownership abstains. Account numbers are never legal issuer IDs or positive seller facts. Extra company, beneficiary, factoring, address or legal-ID clauses must be separately resolved or reject. Configured-buyer-name/payment conflicts remain vetoes. A bank-looking substring in arbitrary prose is insufficient.
- Complete labelled payment method, due date and invoice-reference instructions. Full legal/payment terms may use a bounded clause consumer for statutory late-interest/recovery language and labelled parameters; amounts here never become invoice prices. An unexpected name, role assertion, beneficiary or unconsumed suffix rejects.
- Complete generic acknowledgment prose recognized by a small name-free phrase consumer. This is not an arbitrary free-text grammar; unrecognized prose remains unsupported. Allow ordinary supported phrasing without forcing unrelated merchandise words through party grammar.

Existing contact/payment/reference consumers can be extended at whole-field boundaries. Never whitelist a real supplier's wording or an arbitrary sentence merely because no known buyer name appears. When a safe field spans atoms, validate the complete original baseline/block envelope before consuming each atom exactly once. Maintain a consumed-atom ledger per contextual validator; overlapping field interpretations or omitted text abstain. Distinct positive identity and ancillary contexts cannot claim the same glyph items.

These deterministic boundaries plus independent `nativeRemainder = accounted`, image agreement and full-page non-native judgment provide the first supported class. They cannot prove absence of every possible unknown human/company name in arbitrary text. Unknown or ambiguous content remains review, which is an intentional scope limit rather than a universal invoice grammar.

The first supported consumers are finite: existing complete contact/payment fields; exactly empty `Fax`; bank/account-name fields scoped by a bank heading or both labelled IBAN and BIC as above; complete numbered invoice/order/client/delivery references with optional labelled dates; explicit telephone-order/contact references containing one bounded name; capital/legal-form, R.C.S., SIREN/SIRET, French VAT and APE/NAF clauses; labelled late-interest/recovery-fee payment clauses; and name-free `merci de/pour votre confiance/commande` acknowledgments. Joining stops at one full baseline or consecutive same-role atoms within one parent and the 1.5-glyph-height gap. A consumer must account for every character after ordinary whitespace/delimiter normalization; unknown suffixes, second person/company qualifications, beneficiary/factoring or legal-ID clauses outside their resolved scope veto admission. Future unsupported prose remains review rather than becoming a catch-all remainder. Tests distinguish deterministic marker failures from semantic uncertainty for otherwise syntactically plausible unknown names.

## Assessment, migration and recovery

`nativePartyCorroboration` dispatches strictly by observation version. V1 persisted observations use the unchanged v1 region validator; v2 uses the atom validator over the unchanged catalog. An unsupported version or malformed union fails closed. Never reinterpret a legacy response as v2, copy roles into atoms, rewrite old extraction JSON, or silently rerun/rebind a frozen result. Tests must retain exact historical v1 serialization and outcomes.

Keep the observation field excluded from financial provider schemas/recovery payloads and public DTOs/logs. Persist the private catalog/observation with existing revision/transaction boundaries; this design changes no ledger/database architecture. Required native inspection failure remains an obligation. Do not use native-or-visual positive fallbacks or erase existing conflicts after a requested selector fails.

After validated geometry supports v2 **before dispatch**, the native party request may replace the visual party request for a mixed recovery candidate as well as a billing-only candidate. Preserve existing financial/role recovery requests and their merge authority. Native proof never patches kind, buyer/seller observations, financial evidence, provider issues, dates, rows, units, price bases or amounts. Attach the source-only result to the final recovered invoice and revalidate all selected source facts against that final interpretation. A corrected financial frame/party can pass only when the complete selected native source supports it. No pre-dispatch interpretation snapshot/hash is needed. Changed source/document/invoice/page ownership cannot retarget an old observation. Propagate the sticky native obligation to every final invoice matching the requested ID or occupying an inspected page; failed or unmatched observations remain audit evidence and withhold current proof. Ordinary financial recovery cannot erase a prior party conflict.

Keep one-page/one-exclusive-purchase-invoice support, full-page inline PNG binding, source/native agreement, raster-relevant-text abstention, transport cancellation, no retries beyond current approved correction behavior, refusal suspension and overall deadline/dispatch accounting. The selector replaces a party request, not an extra escalation. Unsupported native geometry discovered before dispatch uses the existing visual route. Selection failure after dispatch cannot fall back to weaker proof.

Party proof clears only its own supported review finding. Missing quantity unit, unsupported price/net evidence, conflicting raw issues or failed reconciliation continue to withhold prices. No code path fabricates a successful price or turns an original failed measurement into a pass. A synthetic party-positive with deliberately missing financial units must remain financially blocked.

## Synthetic verification and implementation boundary

Use synthetic names/addresses/IDs only. Generate a PDF with the existing synthetic-PDF tooling and read it through the actual local `readPdf`/PDF.js native-layout path before building the unchanged catalog. Draw a vertically connected component containing invoice heading/date, a distinct seller-name atom and a complete table-header fragment; separate the seller postal/contact block and a whole compound legal/payment footer. Include a complete configured buyer parent, explicit bank fields, blank Fax, and table/totals with trailing VAT code and mixed decimal precision. Ensure the real catalog actually fuses the intended component before asserting that v1 fails and v2 represents it. Mock only provider transport/semantic responses; do not hand-edit the actual catalog to create the positive.

Required checks:

| Area | Positive | Negative mutations |
|---|---|---|
| Immutable atoms | Catalog/hash unchanged; every row projects once with exact text/items/bounds and baseline association; input permutation preserves canonical output | Invented ID/box/text, duplicate/missing assignment, wrong baseline/parent, source/image/hash drift, overlap, unsupported rotation, ambiguous glyph closure, nonblank residual |
| Buyer envelope | One complete configured parent, coherent optional IDs, labelled attention allowed | Snippet-only assignment, unmarked same-line/adjacent coaddressee, split side-by-side company, mixed configured records, personal/unknown buyer, incompatible IDs, ambiguous block continuation, mixed buyer parent |
| Issuer | Separate whole name/address and complete compound legal row, compatible IDs, same-issuer judgment | Footer-only IDs, beneficiary used as seller, mixed footer company/person, contradictory/malformed VAT/SIRET/R.C.S., dropped capital/APE clause or unknown suffix, different/unknown issuer judgment |
| Frame/table | Fused parent with different complete atoms; all header/body/totals fragments owned; single-row and columnar examples | One heading fragment hidden, skipped/intervening recipient, partial totals baseline, invented column association, party/legal/payment text tagged merchandise, conflicting invoice/date |
| Ancillary | Full bank row and split full-baseline contact/payment fields, empty Fax, bounded terms/acknowledgment | Unknown footer company, unmarked name, extra beneficiary/factor, legal ID hidden as bank account, buyer name in payment field, convenient substring consumption, arbitrary administrative prose |
| Full page | Decorative raster logo with no added relevant identity; all native content accounted | Image-only competing recipient/legal text, unreadable relevant raster, image/native disagreement, unknown remainder, relevant text incorrectly declared absent |
| Separation/compatibility | V1 JSON/outcomes unchanged; v2 schema/persistence round-trip; party-positive and financially sound synthetic admitted through ordinary assessment | V1 interpreted as v2, failed inspection cleared, positive fallback, altered locator, unsupported version, raw/provider issue erased, missing unit/price/net support admitted |

Keep source/ownership tests separate from mocked model judgment tests: synthetic success tests verify application invariants, not model accuracy. Exercise the provider projection and strict union at its boundary, including truncation, cancellation, malformed responses and the sticky obligation. Use fresh-process private serialization coverage where existing persistence tests support it. Full app tests/typecheck/build and disposable PostgreSQL tests remain root-owned candidate checks after implementation review; this design itself does not run them.

Implementation should be limited to a pure atom/context helper, v2 contracts/provider projection, a separate v2 corroboration branch, native recovery eligibility/binding, and directly relevant synthetic tests. Keep v1 code stable instead of refactoring unrelated visual/financial logic. No PDF paint interpreter, image crop subsystem, automatic buyer block clustering, arbitrary language parser or corpus-derived template rules are included.

## Review rulings

The user authorized autonomous defaults and subagent execution. Root incorporated the independent review with these implementation defaults:

1. **Whole-parent buyer scope:** accept the intentional abstention for mixed buyer parents, or expand scope later. This draft chooses abstention; a multi-atom buyer interface is not needed to fix the audited representability problem.
2. **Ancillary coverage:** the finite fields and joining limits above define the first supported class. Unsupported prose abstains; no universal grammar or unrestricted neutral remainder is introduced.
3. **Table geometry:** half-glyph column tolerance, three-glyph table gaps and 1.5-glyph buyer neighborhoods are fixed above and tested at their boundaries. Whole mixed baselines abstain; geometry never proves semantic role.
4. **Mixed recovery timing:** exactly one source-only native request replaces the party request within the existing deadline. Final source/locator validation permits supported interpretation corrections and retains sticky failure obligations without another retry or snapshot.

No real extraction qualifies this architecture yet. Any later informed regression needs its own frozen code/request/measurement scope and preserved prior result; independent holdout, deployment and real-account/export qualification remain separate work.
