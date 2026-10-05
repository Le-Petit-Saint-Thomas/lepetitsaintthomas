# Source layout boundaries and financial evidence audit

Date: 2026-10-01. Source: `a0a425867f1cfb69af350e4b2e80ae64827c02bc`.
Status: design and offline probes only; independent review pending. No production code, contracts, provider prompts, activation, or shadow policy changes.

## Decision

Keep the existing visual method as the first Preview recovery candidate. It can complete Preview without a new native-layout engine **if** separately reviewed buyer and financial evidence fixes produce complete valid observations and the frozen live acceptance/journey gates pass. This audit does not establish that they will. Existing native obligations remain sticky; choosing visual is a pre-dispatch decision for a new authorized attempt, never a reinterpretation of an unsuccessful native inspection.

Do not implement “sort the rows,” “allow one-column continuations,” or “skip shipping baselines” as a complete source-proof repair. Their semantic ownership is not established by geometry. Preserve the current simple native path. For the broader geometry, specify the prospective structured-evidence boundary below and defer implementation unless Preview demonstrates that it is necessary. No full rewrite or hosting move is needed to investigate the demonstrated blockers.

## Financial audit comes before party layout

Two already-measured purchase observations were compared to their hash-bound original PDFs. Fresh offline `readPdf` output matched their complete preserved native text and item objects (semantic comparison, not JSON property ordering). Only field presence, source IDs, geometry, local findings and arithmetic booleans were exposed by the audit. No scorer answers or reasoning content were inspected. The independent High diagnosis was consulted for transport/selection facts. The third purchase has no complete financial observation because its attempt timed out; there is no basis to diagnose its quantities from the other two.

The detailed source-ID ledger stays in ignored `.local/recovery-layout/financial-audit.json` and the controller report. This document uses A and B for the two purchases and invented values in counterexamples.

| Field / condition | Source and observation distinction | Minimal safe action |
| --- | --- | --- |
| A, both `lines[*].netAmount.evidence` | Single-line generic amount-heading/value pairs omit row identity and explicit before-tax meaning. The original has complete row and column geometry, a NET rate heading, a generic amount heading, and separately labelled HT/tax/gross totals. Neither observed quote has an HT label. `net_amount_support` is a **validator finding**, not a provider issue. | Recover a whole-row, whole-column evidence relation. Do not accept a detached amount just because its value occurs or sums reconcile. See the exact repair boundary below. |
| A, both `lines[*].priceBasis` | Null. A NET rate alone does not establish a printed denominator. This absence is advisory; established net amount and purchased quantity can support the existing fallback. | Keep null unless printed basis evidence exists; never manufacture one from arithmetic or package convention. |
| A, `lines[0].quantity` / pack factors | Existing exported quantity support passes; the observed ordered pack-to-piece chain is supported by its quoted count packaging. | No conversion repair demonstrated. Retain complete packaging evidence. |
| A, `lines[1].quantityUnit` | Null with no observed factor/packaging. The corresponding native row contains quantity, description and prices but no explicit supported unit cell. This is source insufficiency in the audited native evidence, not demonstrated model omission of a known unit. | Keep this line incomplete. A separate explicit source unit could resolve it; neither matching amounts nor a buyer fix can. No claim is made that native text exhausts unread visual semantics. |
| A, reconciliation | Provider invoice/line issue arrays are empty; charges are empty; net, tax and gross are present. Observed product amounts sum to observed net, and observed net plus tax matches gross. Reconciliation is nevertheless `incomplete` because the two net-amount role findings block it. | Repair evidence, then recompute the unchanged reconciliation. A matching sum is a diagnostic fact, not permission to bypass the blocking findings. |
| B, `lines[0].quantity.evidence` | The quote combines the observed purchased quantity with a different numeric kilogram measurement in product context. The standalone native metric token is under the rate area, while the quantity cell is separate. Exported quantity support rejects the conflicting quote; rate-basis support passes. | Recover distinctly scoped purchased-quantity and product-measurement evidence if the source establishes them. Do not delete the latter measurement or borrow a price denominator. Otherwise keep base quantity unestablished. |
| B, reconciliation / charges / totals | Provider issue arrays are empty, charges absent, totals present, observed sums coherent, reconciliation `matched`. Quantity support is a line-level finding. | No financial calculation defect demonstrated. Do not turn matched reconciliation into quantity proof. |

The original-source comparisons establish that native text was not lost between the PDF reader and these retained observations. They do not prove that every model field has the right financial role. A source-model distinction is essential: A has omitted row/column context in the **evidence quote**; B has an overbroad conflicting quote and an unestablished interpretation. Neither has a demonstrated bad decimal calculation. A’s missing unit is a separate unresolved condition.

### Smallest recoverable financial boundary

First prefer a complete quote already representable by the current schema. Current `hasSupportedNetAmountEvidence` accepts an explicit line-scoped before-tax scalar or a two-row table containing the exact complete description, a unique explicit before-tax amount column, and the observed value in that column. Preserve original text; never append an unprinted “HT” or “ligne” to make it pass.

For a source that prints only a generic amount heading, a formatting-only parser change is **not sufficient**. A future narrow compatibility path would need all of the following evidence, supplied together and source-bound:

1. Complete table header and complete identified row; exactly one description column and one generic amount column; every competing numeric column retained.
2. Exact description and value binding to that row/column, not value search across the invoice. Repeated descriptions require occurrence/source IDs, not text equality alone.
3. Explicit source support for before-tax role in the same table/invoice scope, including any subtotal, discount, charge and tax-base relationships. HT/tax/gross totals and a matching sum alone do not resolve an ambiguous generic amount column.
4. Independent checks for row-level net/gross/discount semantics; no unit-price column leakage and no mixed tax-inclusive table. All charges remain included in reconciliation.
5. Existing missing-unit, asserted-price-basis, opaque-issue, parent eligibility and reconciliation vetoes remain active. New evidence does not rewrite a previous observation or its findings.

If step 3 cannot be established without a model explanation or arithmetic assumption, there is **no positive financial repair certificate**. Retain the incomplete result. This audit identifies recoverable context to inspect, not a proof that A is already admissible.

Synthetic actual-function counterexamples use an invented product and values: detached `Montant | 12`, detached `Montant HT | 12`, and a complete row under generic `Montant` all reject. A complete own row under `Montant HT` passes. Wrong description, borrowing the rate-column value, and using another row’s total reject. A mixed quantity/product-size quote rejects; a correctly scoped quantity quote passes; a null unit still rejects. Actual `assessInvoice` yields matched for a fully evidenced coherent fixture, incomplete for the isolated quote, mismatch for a wrong total, and incomplete for an unknown charge or missing charge amount. No gate was bypassed in these probes.

## Visual sentinel: additional whole-field ownership diagnostic

Task A's source-bound compatibility probe verified the catalog, complete selected buyer/contact, complete frame/date agreement and empty supplemental source-role conflicts, but a constructed visual observation still returned `visual_billing_native_conflict`. This was a diagnostic reconstruction from native atoms, not a new provider result.

A private instrumented copy of Task A's current function located the first return at the unsupported-placeholder literal-field guard in `nativeRecipientsAgree`, before its native section loop. Removing native pages from this diagnostic still fails because the preserved `invoice.evidence` contains the same unresolved-to-this-panel representation. The exact affected fields are payment observations, not a newly found recipient:

- The complete observed `invoice.evidence[2]` and `[3]` each pass the actual exported `neutralPayment` grammar.
- The constructed panel from source region `r81` splits two otherwise recognized whole sentences into native items `83+84` and `90+91`. That atom-row panel fails `neutralPayment`, so `accounted()` cannot use it to account for the equivalent joined source quote or its complete bank fields (`86`, `87`, `88`).
- Other constructed ancillary panels split label/value relationships among regions `r93` and `r95`. They also fail whole-panel parsing. Source/model role assignments alone cannot fix that.

This narrows the demonstrated problem to the diagnostic panel representation; it does **not** prove that every legitimate complete visual observation fails. Task A owns any narrowly demonstrated whole-field compatibility fix. The first result called for complete source-bound visual field grouping with every ancillary occurrence retained before attributing the failure to the optional layout adapter. No payment/buyer guard was weakened, no observation overwritten, and historical native billing remains withheld.

Follow-up, 2026-10-01: Task A completed that private refinement (`compatibility-refined.cts`, categorical result in `compatibility-refined-result.jsonl`). Source-adjacent sentence pairs were joined only after whole-evidence membership checks; other complete label/value fields were grouped by baseline. All **32/32 ancillary occurrences** remained exactly once, including unknowns, with selected panels, original native text, original invoice evidence and historical obligations intact. Complete payment panels now pass `neutralPayment`; full visual corroboration advances to **`visual_billing_competing_panel`**, with residual groups `r24`/`r77` retained and unresolved. This supersedes the inference that the first constructed-panel rejection proves an unavoidable native-layout blocker, while preserving that fragmentation diagnosis. Neither variant is provider output, live price/visual qualification, nor evidence that an optional engine is mandatory.

Consequently the answer remains conditional: the existing visual path is a feasible Preview candidate without this extension, but date/country fixes alone do not establish Preview readiness. Complete-panel/native agreement passed the refined diagnostic’s earlier guard, but residual competing panels and the separately audited financial evidence must still be resolved. A failed manually reconstructed panel set is neither a successful extraction nor proof that a whole new engine is required.

## Native proof: reproduced boundary

The probes invoke the real exported `layoutText`, `buildNativePartyCatalog`, `verifyNativePartyCatalog`, `nativePartyAtoms`, `canInspectNativePartyCatalog`, `nativePartySelectionV2Schema`, `nativePartyAtomAssignmentsSupported`, and `nativePartyCorroboration`. Selections are synthetic construction labels with invented affirmative judgments; they are not live model results.

| Synthetic source / selection | Items represented / total | Existing result | Proposed treatment |
| --- | --- | --- | --- |
| Simple table | 42/42 | Party proof passes | Keep existing native support. |
| Single-column description continuations | 44/44 | Inspectable; proof rejects | Semantic continuation ownership required; no blanket relaxation. |
| Totals interleaved with shipping | 42/42 | Inspectable; proof rejects | Independent complete blocks required; never relabel shipping as totals. |
| Continuations plus interleaving | 44/44 | Inspectable; proof rejects | Both obligations remain; sorting cannot solve either. |
| Competing recipient | 46/46 | Proof rejects | Retain veto. |
| Reversed native item enumeration | 42/42 | Physical-baseline selection passes; numeric baseline-ID sorting rejects | Treat IDs as opaque. Use verified physical ordering. |
| Merged single-fragment header | 37/37 | Inspectable; proof rejects | No invented column split; preserve merged spans in an adapter. |
| Footer text aligned in body’s description column | 43/43 | Proof rejects | Alignment is not continuation ownership. |
| Labelled recipient inserted as continuation | 43/43 | Proof rejects | Retain recipient veto. |
| Bare personal-name-shaped continuation | 43/43 | Proof rejects | Cannot infer “product” from lack of recipient label. |
| Same name-shaped fragment with numeric second anchor, declared merchandise | 44/44 | Geometry/party checker passes under the invented positive judgments | Adversarial ambiguity: geometry cannot substantiate those judgments. Do not use this as a positive fixture for a new certificate. |
| Second invoice frame on the same page | 43/43 | Proof rejects | Exclusive page assignment is not exclusive document ownership. |
| No totals in source | 34/34 | Party proof passes | Party proof does not certify financial completeness. Financial totals/reconciliation remain independent. |
| Empty body selector | All source retained | Schema rejects | No positive certificate. |
| Empty totals selector while totals atoms remain | All source retained | Schema permits; proof rejects | Exact coverage must not hide the remaining totals. |
| Only first body row selected in combined source | All source retained | Schema permits; proof rejects | A valid prefix is not a complete table. |
| Nonblank unpositioned residual recipient text | 43/43 (42 atoms + 1 residual) | Inspectability rejects | Keep the residual and withhold; no dropping to obtain coverage. |

All cases account for every source item; zero items are silently unaccounted. Accounting is not semantic resolution: in rejected cases all items are preserved but some ownership remains unproved. The adversarial two-anchor case illustrates that a finite geometry rule cannot distinguish an unknown name from an arbitrary product description. A model’s chosen role is also not independent source proof.

The actual code checks consecutive **catalog-array** baselines, whole-role ownership, at least two occupied original-item horizontal anchors per body baseline, and consecutive totals after the body. Catalog construction groups by transformed physical position; catalog IDs derive from source indices and are not sortable reading-order coordinates. The full buyer, issuer, frame, residual and ancillary guards are additional requirements.

## Why a new native certificate is not established

Consider two documents with the same boxes, text baselines and numeric anchors. One has a legitimate single-column product continuation; the other has an unmarked coaddressee in that position. Geometry and adjacent-gap thresholds are identical. A bounded geometry algorithm can preserve both and identify candidates, but cannot assign the required semantic ownership without more evidence. Even a full list of consumed IDs cannot resolve that distinction.

The tempting alternatives fail:

- Sorting fixes order only; it cannot add a second occupied column or remove interleaved blocks.
- Taking a contiguous prefix omits merchandise/totals already in the source.
- Treating every one-column row as a continuation hides footers and recipients.
- Treating every other column as shipping assumes whole-address role and page scope before proving them.
- Treating all full-page model assignments as a certificate confuses coverage with correctness.

Therefore this task does not propose a positive native-only certificate for these broader shapes. Unsupported or ambiguous sources must remain undetermined. The next extension, if required, should preserve stronger structured evidence rather than progressively relaxing the existing predicate.

## Prospective lossless evidence and candidate envelope

This revised boundary intentionally stops at **lossless evidence retention and candidate-graph consistency**. It does not define a semantic ownership verifier. Positive party, continuation, layout-ownership and exclusive-frame certificates are **unavailable**, pending a separately reviewed verifier design. There is no `structure-verified` state. A graph can be internally consistent while every semantic role remains unknown.

These are design definitions, not exported runtime types or implementation authorization. Existing `NativePartyCatalog`, `NativePartySelectionV2`, visual observations and shadow records remain immutable and compatible with their original paths. No adapter may relabel `shadow-v1` as live evidence or make it eligible for valuation.

Docling exposes text provenance, hierarchy and table structure, including `charspan`, row/column spans, end offsets and header flags. The envelope retains these claims without treating them as ownership proof. [Docling document model](https://docling-project.github.io/docling/concepts/docling_document/), [Docling reference](https://docling-project.github.io/docling/reference/docling_document/).

### Coordinate registry and bindings

Every box references exactly one stable coordinate-space ID; a page number alone never selects a transform. Registry IDs are hash-bound occurrence IDs, not positions in an array. The first design supports full-page renders only; partial-page crop/render provenance is retained privately but is unsupported by this envelope. The canonical page is the rotated PDF crop box in **points, top-left origin**, with extent `[0,0,widthPt,heightPt]`.

```ts
type Hash = string; // lowercase SHA-256 of retained bytes/canonical serialization
// All namespace suffixes are nonempty, stable within the hash-bound envelope.
type SpaceId = `space:${string}`;
type RenderId = `render:${string}`;
type SourceId = `leaf:${string}`;
type NodeId = `node:${string}`;
type BlockId = `block:${string}`;
type TableId = `table:${string}`;
type RowId = `row:${string}`;
type CellId = `cell:${string}`;
type ContinuationId = `continuation:${string}`;
type FrameId = `frame:${string}`;
type Rect = { xMin: number; yMin: number; xMax: number; yMax: number };
type Affine = [number, number, number, number, number, number];
// x' = a*x + c*y + e; y' = b*x + d*y + f.
type CoordinateSpace = {
  id: SpaceId; page: number; sourceHash: Hash;
  kind: "pdf-user" | "native-viewport" | "docling-page"
      | "render-raster" | "ocr-raster" | "canonical";
  unit: "pt" | "px";
  origin: "top-left" | "bottom-left";
  extent: Rect; // raw numeric coordinate domain, including nonzero PDF origins
  canonicalSpaceId: SpaceId; toCanonical: Affine;
  renderId: RenderId | null;
  rawOutputHash: Hash; rawRef: string;
};
type RenderBinding = {
  id: RenderId; page: number; sourceHash: Hash; imageHash: Hash;
  rendererRevision: string; pixelWidth: number; pixelHeight: number;
  rasterSpaceId: SpaceId; canonicalSpaceId: SpaceId;
  rotation: 0 | 90 | 180 | 270;
  pdfCropBox: { spaceId: SpaceId; rect: Rect };
};
type LocatedBox = {
  spaceId: SpaceId; rect: Rect;
  rawOutputHash: Hash; rawRef: string; // retained original box/producer record
};
type SourceSpan = { sourceId: SourceId; start: number; end: number };
// Inclusive/exclusive Unicode-code-point offsets into the unchanged leaf text.
type EvidenceLeaf = {
  id: SourceId; page: number;
  channel: "pdf-native" | "docling-native" | "tesseract";
  text: string; rawOutputHash: Hash; rawRef: string;
  sourceOffsets: { start: number; end: number; unit: "codepoint" | "utf16" } | null;
  box: LocatedBox | null;
  nativeItemIds: string[]; // claimed exact correspondences, not implicit truth
  ocr: { renderId: RenderId; block: number; paragraph: number;
    line: number; word: number } | null;
};
type EvidenceNode = {
  id: NodeId; page: number; rawOutputHash: Hash; rawRef: string;
  parentNodeId: NodeId | null; childNodeIds: NodeId[];
  label: string; text: string; // unchanged engine claims
  provenance: { page: number; box: LocatedBox | null;
    charspan: [number, number]; offsetUnit: "codepoint" | "utf16" }[];
  leafSpans: SourceSpan[];
};
```

Coordinates have the following complete validation boundary:

1. Exactly one canonical space per page; it references itself with identity transform, point units and top-left origin. Every other space references that same page's canonical space. `pdf-user` and `docling-page` use points; native viewport/render/OCR spaces use pixels with dimensions from their actual producer. A native viewport's pixel unit is its recorded PDF-reader viewport scale, not an assumption of 72 DPI. All retain raw output/hash/reference, origin and extents. PDF user space may have nonzero/negative crop-box minima; dimensions are positive differences of its recorded extrema.
2. Every extent, box and transform coefficient is finite. Extents and non-null boxes are nondegenerate (`xMax>xMin`, `yMax>yMin`). Each raw box is wholly within its referenced extent; no clipping, clamping or swapping is allowed. Reject any excess beyond `1e-6` in that space's units. Missing geometry stays `null`, retained as unresolved geometry; it is never assigned a fabricated box.
3. For `[a,b,c,d,e,f]`, require `abs(a*d-b*c) > 1e-12 * max(1,abs(a),abs(b),abs(c),abs(d))²`. Compute the inverse; all four extent corners must map bijectively to the four canonical extent corners within `1e-6` points. Round-trip those corners through the inverse within `1e-6` source units. This full-page contract rejects shear, displaced crops and unsupported transforms rather than guessing a mapping. Transform all four box corners and take their enclosing canonical rectangle; check bounds and positive area again. Original box/space/transform remain retained; canonical bounds are derived, not substituted for raw provenance.
4. A `LocatedBox` must reference an existing space of its own record's page and compatible channel: PDF-native → pdf-user/native-viewport; Docling-native → docling-page; Tesseract → ocr-raster. Node provenance follows Docling-native compatibility. Candidate block/cell boxes below may reference any declared same-page space but remain producer claims. Each box's raw output hash/reference must resolve in the retained immutable output registry; record and referenced space must share the envelope source hash.
5. Render and OCR spaces have a non-null `renderId`; other kinds have null. Every render binding resolves to its actual retained image bytes: hash, decoded integer pixel dimensions, source PDF hash, page, renderer revision, crop-box space/extent and declared rotation must match the recorded invocation. Its raster space is top-left pixels, extent `[0,0,pixelWidth,pixelHeight]`. Each OCR space uses that exact render binding and pixel extent/transform; a different raster requires a different render ID and image hash. A Tesseract leaf's `ocr.renderId` must equal its box space's binding. OCR without a box still needs that render binding. Same dimensions alone never establish the image binding.

Synthetic mixed-space example: a bottom-left PDF/Docling 600×800-point page maps with `[1,0,0,-1,0,800]`; its 1200×1600-pixel top-left render/OCR space maps with `[0.5,0,0,0.5,0,0]`. Raw PDF rectangle `[60,600,120,640]` and OCR rectangle `[120,320,240,400]` both normalize to canonical `[60,160,120,200]`. The focused check verifies this and rejects wrong image/source bindings, missing spaces, singular/nonfinite/displaced transforms, cross-page spaces and invalid/out-of-bounds rectangles. It uses no model runtime.

### Explicit candidate reference graph

The following graph proposes how retained occurrences might relate. “Member,” “parent” and “continuation” below describe links in a **candidate**, not accepted semantic ownership. Unknown/ambiguous roles are valid retained outcomes and never become neutral exclusions or merchandise.

```ts
type Role = "header" | "body" | "totals" | "party" | "shipping"
  | "payment" | "contact" | "administrative" | "blank" | "page-counter";
type RoleHypothesis = {
  outcome: "unknown" | "ambiguous" | "proposed";
  candidates: Role[]; evidence: SourceSpan[];
};
type BlockCandidate = {
  id: BlockId; page: number; nodeIds: NodeId[]; rawRefs: string[];
  leafIds: SourceId[]; box: LocatedBox | null;
  tableId: TableId | null; role: RoleHypothesis;
};
type TableCandidate = {
  id: TableId; page: number; blockId: BlockId; nodeIds: NodeId[];
  rowIds: RowId[]; columnCount: number; headerCellIds: CellId[];
};
type RowCandidate = {
  id: RowId; tableId: TableId; index: number; cellIds: CellId[];
};
type CellCandidate = {
  id: CellId; tableId: TableId; anchorRowId: RowId; coveredRowIds: RowId[];
  leafSpans: SourceSpan[]; box: LocatedBox | null; nodeIds: NodeId[];
  rowStart: number; rowEnd: number; columnStart: number; columnEnd: number;
  rowSpan: number; columnSpan: number;
  columnHeader: boolean; rowHeader: boolean; rowSection: boolean;
};
type ContinuationCandidate = {
  id: ContinuationId; tableId: TableId; childCellId: CellId;
  outcome: "unknown" | "ambiguous" | "proposed";
  potentialParents: { parentCellId: CellId; evidence: SourceSpan[] }[];
  // Even one proposed parent is not a positive continuation certificate.
};
type AdjacencyCandidate = {
  blockIds: [BlockId, BlockId]; // undirected canonical lexicographic order
  relations: ("touches" | "overlaps" | "consecutive-y" | "intervenes")[];
  evidence: SourceSpan[];
};
type FrameCandidate = {
  id: FrameId; page: number; blockIds: BlockId[];
  referenceSpans: SourceSpan[]; dateSpans: SourceSpan[];
  competingFrameSpans: SourceSpan[]; unresolvedSpans: SourceSpan[];
  scopeStatus: "unchecked" | "ambiguous";
  exclusiveFrameProof: "unavailable";
};
type CandidateEnvelope = {
  version: "prospective-candidate-envelope-v1";
  sourceHash: Hash; envelopeHash: Hash; engineRevision: string; modelDigest: string;
  originalNativeCatalogHash: Hash | null;
  retainedOutputs: { hash: Hash; locator: string }[];
  spaces: CoordinateSpace[]; renders: RenderBinding[];
  leaves: EvidenceLeaf[]; nodes: EvidenceNode[];
  blocks: BlockCandidate[]; tables: TableCandidate[];
  rows: RowCandidate[]; cells: CellCandidate[];
  continuations: ContinuationCandidate[]; adjacency: AdjacencyCandidate[];
  frames: FrameCandidate[]; residualLeafIds: SourceId[];
  sourceCoverage: "complete" | "partial";
  warnings: string[];
};
type EnvelopeDecision = {
  status: "invalid-envelope" | "candidate-envelope-consistent";
  sourceHash: Hash; envelopeHash: Hash;
  referenceErrors: string[]; unresolvedLeafIds: SourceId[];
  semanticOwnership: "unavailable";
  continuationOwnership: "unavailable";
  exclusiveFrameProof: "unavailable";
  admissionEvidence: false;
};
```

Graph consistency checks are finite mechanical checks, not an unspecified “unambiguous ownership” predicate:

- **Namespaces and resolution:** each ID has its stated prefix and occurs exactly once in its registry. All typed references resolve in that registry on the same page (rows/cells inherit page through their table). Native item IDs resolve only in the separately retained native catalog. Every raw reference resolves within its recorded output hash; block `rawRefs` must resolve through its `nodeIds` or member leaves. Duplicate array references reject. Nodes have reciprocal parent/child links, no cycles and valid source spans; hierarchy may overlap leaves but cannot increase elementary coverage.
- **Complete occurrence accounting:** every leaf belongs to exactly one block's `leafIds` or to `residualLeafIds`, never both. This partitions source occurrences for inspection only. A missing/unpositioned/unknown leaf is preserved; its geometry/role remains unresolved. All native, Docling and OCR channels remain separately retained, including duplicates across channels. No string deduplication or preferred-channel deletion. A nonblank original native item missing from the native leaf correspondence prevents `sourceCoverage="complete"`. A consistent partial envelope is possible but never admission evidence.
- **Tables/rows/cells:** table↔block links are reciprocal and one-to-one. Table row IDs are ordered by consecutive zero-based index, with reciprocal row.tableId. `columnCount` is a positive integer. Each cell belongs to exactly one table; start/end are half-open, within row/column bounds; differences equal positive spans. Its anchor is the row at rowStart, and coveredRowIds exactly match the complete interval. Each row's cellIds equals the set of cells covering that row, without duplication; headerCellIds exactly equals cells with columnHeader=true. Cells in one table cannot overlap grid positions or leaf text spans; merged cells keep one occurrence with multiple covered rows/columns. Every cell leaf is in that table's block; unused block leaves remain visible outside cells. Across independent channels, retain separate table candidates; do not combine native and OCR cells into one financial row. A node reference supplies provenance, not proof that a candidate table is correctly interpreted.
- **Continuations:** childCellId and every potential parent resolve to distinct cells in the same table; the child has at most one continuation-candidate record. No parent is the child; no cycle is permitted in the union of candidate links. Every relation evidence span resolves and belongs to the table's block. Outcome unknown has zero parents; proposed has exactly one; ambiguous has at least two distinct parents. Ambiguous alternatives remain stored, not selected. A dangling child/parent, wrong table or contradictory reciprocal membership is invalid; one consistent proposed link still leaves continuationOwnership unavailable.
- **Roles and adjacency:** unknown role has no candidates, proposed exactly one, ambiguous at least two distinct candidates; evidence references remain intact. No role tag receives a verifier-approved state. Adjacency references distinct existing same-page blocks, once per unordered pair, with nonempty distinct relations. For mechanical geometry claims (`touches`, `overlaps`, `consecutive-y`), a future adapter must recompute them using normalized boxes and declare its deterministic ordering/tie rules before runtime use; this revision tests reference validity only and does not certify adjacency truth. `intervenes` is retained as a candidate assertion with evidence; it is not an exclusion rule. Include every intervening/nearby block and all residuals in the inspection envelope; an omitted block cannot be repaired by declaring adjacency complete.
- **Frames:** references/date spans, competing-frame spans and unresolved spans reference preserved leaves on the indicated page. Each frame block ID resolves there. A whole-source scan and image are required inputs for any later frame verifier, but an exclusive page assignment, one apparent frame, a matching reference/date or an engine label does not prove that only one invoice exists. This revision issues **no exclusive-frame evidence**; even a sole `unchecked` candidate has exclusiveFrameProof unavailable. Multiple possible frames/conflicts remain ambiguous. No downstream consumer may infer exclusivity from a consistent graph or an empty competingFrameSpans array.

The one-page envelope is bounded to 2,000 leaves, 2,000 cells, 8,192 retained source-text code points and 300,000 canonical JSON bytes. Retained outputs may be larger privately; overflow never produces a silently truncated complete envelope. Invalid Unicode, nonfinite geometry, dangling/conflicting references or impossible spans make the envelope invalid. Missing geometry, unknown/ambiguous roles, partial coverage and unresolved source disagreements are retained as unresolved; consistency of such data is not a success claim about extraction. Hashes bind retained original/engine output and the entire envelope, including coordinate registries and references; later runtime use would require independent reconstruction/hash tests, not trust in a persisted status.

**Downstream contract:** neither EnvelopeDecision status is admissible party, financial, continuation or exclusive-frame evidence. The only permitted consumer at this stage is private diagnostic/candidate inspection; no production assessment consumes these proposed types. A separately reviewed verifier design must define narrow source-supported acceptance rules, exact existing validator interfaces and counterexamples before any positive certificate type or admission integration exists. Original native/visual obligations, opaque issues, financial/unit/reconciliation gates and permanent shadow vetoes cannot be cleared by this envelope. This design does not promise that Docling can resolve the disclosed name-versus-product ambiguity.

The focused private sketch passes 32 synthetic cases (5 internally consistent, 27 rejected), covering matching PDF-point/OCR-pixel boxes; bad transform/image/source/space bindings; complete reciprocal table/row/cell links; dangling and conflicting links; continuation-child references and cycles; unknown/ambiguous outcomes; and ambiguous frames. They exercise a private demonstration of the proposed mechanical contract, **not product exports or a semantic verifier**. Every internally consistent fixture still returns semantic/continuation/exclusive-frame proof unavailable and admissionEvidence=false.

### Existing converter gaps, reproduced without loading models

`services/mercurial/invoice-evidence/convert.py:54-81` copies table start row/column and optional bounding box but drops row/column spans, end offsets, header flags, text charspan and hierarchy. A synthetic merged cell with a 2×3 span loses those fields through the actual `canonical_docling`. The actual `parse_tsv` emits Tesseract `word_num` as `column`; two words in one sentence become columns 1 and 2. Those are word ordinals, not invoice table columns. Existing tests prove start offsets/bounds and channel separation; they do not qualify a lossless merged-cell adapter.

The pinned service is Docling 2.129.0, CPU, two threads, models prefetched at image build, independent OCR, a 65-second process-group deadline and bounded input/output. These constraints remain on a VM. Docling documents offline artifacts and table cell matching controls; a native parser alone supplies no equivalent learned layout/table reconstruction. [Advanced options](https://docling-project.github.io/docling/usage/advanced_options/).

TypeSafe’s candidate-selection pattern is relevant architecturally: enumerate occurrences in code, choose an existing candidate or none, copy the original source, and calculate in code. Its structure-recovery cookbook separately asks about adjacent-line continuation and block roles; it preserves words rather than regenerating them. Apply those patterns to candidate IDs with complete context and explicit unresolved outcomes, without switching the approved direct Flash High provider or adopting cookbook confidence thresholds as validation. [Pre-parsed value extraction](https://docs.typesafe.ai/cookbooks/pre_parsed_value_extraction_cookbook), [Structure recovery](https://docs.typesafe.ai/cookbooks/autoformat).

## Compact source-ID projection, offline only

The synthetic equivalent has 69 atoms, 48 baselines and 126 native items: 76 atom-owned items plus 50 disjoint residuals, including two nonblank residuals. All strings, blank items, original per-item geometry, ordering and source membership remain represented. The original full catalog is kept server-side unchanged. Its intentionally unpositioned nonblank residuals are not positive billing proof.

The candidate projection emits each item string once, with local numeric occurrence IDs bound to `sourceHash` and `catalogHash`; atom/region/baseline relationships refer to IDs. Atom bounds and full native transforms remain available. The full canonical data and the deterministic join/projection version remain server-side, so whitespace joins, source IDs and bindings can be rebuilt exactly. This is a lossless relationship projection, not deletion of source text. The current source ID is an occurrence, never a deduplicated string key.

Compact JSON character counts (`JSON.stringify`, synthetic ASCII; not tokens):

| Section | Current projection | Candidate projection |
| --- | ---: | ---: |
| Atom records | 15,765 | 7,580 |
| Regions | 1,022 | 1,018 |
| Baselines and repeated fragments | 23,763 | 4,181 |
| Residual payload / residual ID list | 9,808 | 177 |
| Single complete item-text/geometry dictionary | Included in overlapping atom/residual representations | 15,908 |
| Other scalar metadata, viewport and fonts | Remaining envelope | Remaining envelope |
| Complete JSON projection | 50,497 | 29,237 |
| Full canonical catalog retained server-side | 67,993 | 67,993 |

The two residual strings and all 50 residual occurrences survive in the item dictionary. Coverage is 126/126; unaccounted items = 0. No text is omitted to make the result small. The prior recorded request used 33,057 input and 22,200 reasoning tokens; this is historical diagnosis, not a measurement of the candidate. No live quality, token savings, latency improvement or cap suitability is claimed.

The one-process synthetic catalog/projection run took approximately 15 ms and 79 MB RSS. The converter dictionary/TSV probe took approximately 28 ms and 18 MB peak RSS. These are tiny pure-function measurements, not PDF/model preprocessing benchmarks. The available test virtualenv has no Docling, docling-core or torch; no weights were downloaded and no CPU model benchmark was run. These measurements do not justify a persistent worker, a VM size or a hosting purchase. Later representative cold/warm CPU-memory/deadline measurements would be required.

## Smallest subsequent work and qualification

The integrator should first address the demonstrated visual whole-field compatibility and the separate financial evidence boundary. A financial fix must have positives and negatives for exact row identity, repeated descriptions, column leakage, wrong row totals, net/gross ambiguity, unresolved units, complete pack factors, opaque issues, and real charge/total mismatches. Synthetic success cannot close the consumed live acceptance gate.

Only if that route cannot supply complete admissible proof should an independently reviewed implementation plan introduce the prospective adapter. Start with the pinned converter’s lossless provenance representation and pure synthetic contract tests. Add no automatic routing switch, queue framework, model fallback, provider experiment, or shadow promotion. Defer ambiguous shapes rather than manufacturing ownership.

Preview readiness is separate from this document’s completion. Fresh review, ordinary authenticated Preview qualification with newly authorized accounting, the frozen price/exclusion gates, copied-price inventory save/reload, and immutable Excel verification remain necessary. Purchased quantity must never become physical stock. A VM changes execution placement; it cannot establish a buyer, quantity, amount role, complete source ownership, or a correct price.

## Reproducibility

Private scripts/results are in `.local/recovery-layout/`: `financial-audit.cts`, `original-check.cts`, `financial-probes.cts`, `geometry-probe.cts`, `residual-probe.cts`, `projection.cts`, plus JSON/log outputs and private originals. Run Node scripts with `env -i PATH="/opt/homebrew/opt/node@22/bin:$PATH" NODE_ENV=test apps/mercurial/node_modules/.bin/tsx <script>`. Node 22.23.3 and frozen pnpm 10.31.0 dependencies were used. The converter probe directly imported the existing Python functions with synthetic dictionaries/TSV and no model load.

No production implementation changed, so no product build, deployment verification, or broad test suite is claimed. The focused probes passed their assertions. The controller report records setup errors, exact source mappings, commands, outcomes and remaining uncertainty. The review-fix contract probe is separate: `.local/recovery-layout/contract-envelope-probe.py` checks the proposed mechanical design only; it implements no positive semantic verifier. Independent design review is scheduled by the controller; no reviewer was dispatched by this worker.
