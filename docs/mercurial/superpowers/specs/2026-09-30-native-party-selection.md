# Native party selection

## Intended result

Recover usable purchase prices when financial observations are sound but the second AI reading changes an address, drops a legal identifier, or draws an inaccurate rectangle. The model selects whole PDF text regions; the application retains the exact source text. David's inventory and complete Excel remain the product goal. This change does not reduce the original corpus or acceptance requirements.

The user requires DeepSeek v4.1 Flash with Max effort, no Kimi fallback, autonomous implementation, subagents and TDD. The confirmed restaurant names and explicit attention-contact exception remain unchanged. Personal purchases, unmarked personal coaddressees, CFB and unknown buyers do not supply prices.

## Architecture

The PDF reader retains bounded native text geometry. A deterministic catalog groups complete native text runs into source regions without company names, addresses, supplier templates or model output. The selector receives that complete catalog and the original page image. It returns region IDs and semantic judgments, never replacement source text or rectangles. The server binds the response to the source, image, catalog and request and independently applies the existing financial assessment.

This establishes source membership and exact text, not perfect role recognition. In particular, an unlabeled recipient's billing role, hidden or image-only text, and image/native agreement remain explicit model judgments. Do not describe those judgments as deterministic proof. Full-page inspection is sufficient for this first version; do not add a raster-crop or complete PDF-paint interpreter.

## Supported first class

- One page, one exclusively assigned purchase invoice, with a source invoice heading/reference and date matching the observation.
- The only retry finding is `billing_role`; financial fields and provider issues remain untouched. Other layouts and financial/role recovery continue through the existing path.
- Horizontal left-to-right native text with finite geometry, complete text inventory, and a complete source-derived buyer region and legal issuer record. Decorative raster branding that adds no new or competing party, legal-identity or invoice-role information is allowed and supplies no positive legal fields; additional or ambiguous image-only party/role/legal information is `relevant_text` or `unknown` and withholds prices. Missing positive buyer/issuer text cannot be supplied by pixels.
- One whole configured buyer name/postal identity. An explicit attention contact is allowed. Never combine different postal records or discard additional names.
- A complete native legal issuer name agreeing with the financial seller name, source street/locality, and at least one complete labelled SIREN/SIRET/French VAT identifier. All present identifiers must be coherent; any observed financial tax ID must agree. Financial `seller.address` formatting is not an authority and is never rewritten.

The page may contain shipping, payment, contact, administrative, invoice metadata, merchandise and totals regions. Administrative is bounded to complete labelled payment/tracking/contact fields, including labels and values linked on shared baselines; it cannot absorb an unlabelled name, legal ID or unknown remainder. Each region is assigned exactly once. Unknown/other-party assignments, contradictory roles, competing recipients, unreadable relevant content and source disagreement withhold prices. Whole recipient and payment predicates remain stricter than a model's role label. Columnar merchandise and split totals are checked across complete source baseline rows in their table/amount scope, while the legal issuer may have complete inline postal and ID fields plus a separate postal/contact header. A model cannot hide arbitrary header/footer text as merchandise or totals. A name inside a genuine product description is still a semantic distinction, not a universal regex guarantee.

## Source catalog

Preserve all original PDF text items, including blanks, with source hash, page and source item index. Add bounded PDF.js font names and the corresponding ascent/descent/vertical styles so adjacency uses font-metric envelopes. Retain the held reader's all-or-nothing validation, Unicode behavior and existing resource limits. Do not integrate its unrelated native table interpreter.

For the first horizontal class, derive viewport coordinates and join runs on the same baseline within `0.06 * min(height)`, across gaps of at most `2 * max(height)`. Join fragments into maximal vertical components when horizontal intervals overlap and the vertical ink gap is at most `1.5 * max(height)`. A connected component is indivisible to the selector. Retain ambiguous/nonhorizontal residual text as visible inventory; it may not provide positive identity evidence. Blank runs remain accounted for. Component/row/item ordering and IDs are deterministic under input-array permutation that preserves source indices. Overlaps, unsupported geometry or ambiguous closure must be explicit rather than silently discarded.

The catalog contains source geometry, derived regions, complete shared baseline rows (including separated label/value fragments), and a canonical hash. Assessment recomputes grouping and verifies complete membership, source/page/native-text agreement and the catalog hash. The model cannot supply or alter the catalog. Exact source fields may be parsed from complete rows, but arbitrary model substrings cannot become evidence.

The selector receives a complete, compact projection: region IDs, all region rows/text/bounds, shared-baseline links and every nonblank residual item, together with the catalog hash and image. Raw transform/font arrays need not be duplicated into the request. Residual blanks and one complete, spatially coherent `Page 1/1` counter, even when split into adjacent native items, can be accounted for statically in this single-page class; other nonblank residual text makes the native route unsupported before dispatch. Do not concatenate unrelated residual fragments to manufacture a harmless counter. Payment/contact labels and their values may occupy different whole components: consume complete shared-baseline fields across those assigned components while retaining every item and rejecting unknown residue.

## Observation and admission

Use distinct server-owned native source, observation and inspection-obligation fields. Exclude them from the financial provider schema and recovery payload. Persist them in private extraction JSON; public DTOs and logs do not expose invoice text or images.

The strict selector contract contains a complete assignment of known region IDs, a single buyer region, legal issuer region IDs, invoice anchor IDs, and explicit judgments for billing role, issuer role, native remainder, full-image agreement and non-native content. Region IDs must exist, assignments must be exhaustive and unique, selections must match their roles, and unknown/conflicting judgments fail. Trusted restaurant identities are server-only and are not selector hints. Source text is untrusted data, never instructions.

The native route replaces the visual party request for a supported candidate; it does not add a third provider call. Once requested, failure remains an obligation, with no fallback to a weaker positive. Unsupported geometry discovered before dispatch uses the existing visual route. Do not use `nativeSupported || visualSupported` or erase existing source conflicts. Invoice kind, parties, rows, raw issues and observed financial values stay unchanged.

Use `deepseek-v4.1-flash`, `thinking: { type: "enabled" }`, `reasoning_effort: "max"`, 24,000 output tokens and at most 120 seconds within the existing extraction deadline. Preserve bounded request/response parsing, cancellation, refusal suspension and no credential cycling.

## Verification and release

TDD must demonstrate actual prices from unchanged synthetic financial observations and refusal for personal/coaddressee, CFB, shipping/payment swaps, incomplete source, foreign IDs, contradictory legal IDs and raw financial issues. Exercise the real PDF reader and catalog, not only ideal hand-authored regions. Source and selector tests remain distinct from model accuracy evaluation.

After implementation review and offline checks, one new native-selector request may test the already-informed source under a separately recorded one-call diagnostic budget. Freeze source/code/request inputs first, disable automatic retries, preserve captures and original outcomes. Reuse the exact saved financial response only if its current request hash matches; label this a hybrid diagnostic, never a fresh full-pipeline benchmark. The previous 12-call visual comparison remains exhausted and unchanged. Stop this diagnostic after one request regardless of outcome; additional evaluation needs a separately reasoned plan, not repeated parameter tuning.

Run full disposable-PostgreSQL tests, typecheck, build and deployment packaging on the reviewed candidate. Publish through the established sanitized-tree procedure; integration ancestry contains historical secrets and must never be pushed. Preview deployment and real account reprocessing follow qualification, not a synthetic pass. The independent corpus and David's actual Excel acceptance remain outstanding until measured.
