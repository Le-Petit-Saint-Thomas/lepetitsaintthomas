# Mercurial V2 delivery recovery: research and decision record

Research date: 1 October 2026. This is a proposed recovery design, not a claim that invoice acceptance is fixed.

## Recommendation

Finish the existing visual party-review path and add useful provider diagnostics before another paid qualification. Keep the web application on Vercel for this work. A persistent Hetzner worker is a sensible option for sustained document processing or local OCR, after a measured need for it. Moving the whole application today would leave the demonstrated extraction defects in place and introduce another deployment to qualify.

The immediate work can be divided between three agents: buyer-proof compatibility, transport diagnostics, and a financial-field audit with a source-layout alternative. One integrator then selects the smallest reviewed candidate and owns acceptance. The layout extension is conditional; it is not an instruction to build Docling, a new queue, a new provider integration and a hosting migration together.

## Scope and authoritative state

The product under investigation is the V2 worktree at `/Users/maximebourmaud/.codex/worktrees/mercurial-v2/mercurial`, branch `codex/mercurial-v2-integration`. The checkout at `/Users/maximebourmaud/LePetitSaintThomas/mercurial` contains the older application and is not the implementation target.

The operative goal is usable Preview prices followed by a genuine import → mercuriale → inventory → save/reload → Excel journey. Production activation and broader independent corpus qualification remain separate. The original plan's larger corpus requirements still matter for eventual production readiness; passing five documents will not qualify the whole mailbox.

| Component | Evidence available | Remaining gap |
| --- | --- | --- |
| Google/Gmail | Real sign-in, read-only consent and initial collection previously verified on the stable Preview origin | Recheck the final promoted candidate without changing Google callbacks unnecessarily |
| Private originals | R2 retrieval and byte identity passed, including the latest deployed attempt | Retain authenticated access and tenant isolation through final release |
| Data, inventory and Excel | Transaction/concurrency checks, synthetic inventories and immutable exports already exercised | Connect an independently correct, freshly inferred AI price to that journey |
| Direct DeepSeek High | Eight accounted local dispatch attempts; seven complete HTTP 200 responses and one unknown HTTP outcome | JSON completion, useful prices and reliable diagnosis remain unqualified |
| Frozen five-document check | Zero of four independently priceable lines became usable; two exclusions were not proved by the incomplete run | Complete business acceptance, including the unattempted documents |
| Ordinary deployed upload | Ingestion completed; three of three printed values and one of one conversion scored correctly; zero of one usable price | Buyer proof withheld the price; the inventory journey was correctly left unrun |
| Prepared visual mode | Local commit `a0a425867f1cfb69af350e4b2e80ae64827c02bc`; 2,828 synthetic tests passed, 92 conditional integrations skipped; typecheck passed | Independent review, build, activation and real-source qualification have not happened |

The published High candidate is `3d4249eba75d98a187b979229f1a38d5e3f35755`, equivalent in tracked content to integration revision `67e7620fe3e53f0540090b1ce038b3a5eb204459`. The stable Preview alias was deliberately not promoted after failed business acceptance. The prepared visual-mode commit is local only.

The canonical outcome is the ignored `.local/direct-deepseek-high/delivery-outcome-v2.json`, supported by the accounting audit, immutable captures, cloud business score and independent failure diagnoses. Its predecessor has a preserved errata file; use V2 when counting requests. Current cumulative accounting is **70 charged/held requests and 5,991,548 ms**, against **80 requests and 6,300,000 ms**. Three cloud reservations remain held in full. Numerical headroom does not authorize another check: the approved local and deployed High checks have both been consumed. This research made no paid provider call, deployment, queue reset or business-data mutation.

## What actually failed

### 1. Receiving HTTP 200 and producing an admissible price are different outcomes

The deployed High attempt finished in an observed 143,611 ms window. Its original was retrievable and its observed financial fields/conversion passed the independent scorer. Assessment still returned `buyer_billing_role_unestablished`. This is direct evidence that at least this failure occurred after successful ingestion and extraction, inside acceptance.

The native observation was complete, had no unknown assignments, and reported billing recipient, same legal issuer, accounted native remainder and image/native agreement. It also reported five issues and `nonNativeContent: relevant_text`. `nativePartyCorroboration` in `apps/mercurial/lib/extraction/native-party-billing.ts` rejects nonempty issues and requires `no_relevant_text`; a positive agreement judgment cannot override those vetoes. `billing-support.ts` keeps a requested native inspection binding even after later processing.

Some issue entries read like explanations of benign context or successful checks. That does **not** establish that they are harmless: the separate image-only relevance judgment remains blocking, and the image has not been independently proved free of competing identity. Clearing stored issues, accepting a logo by name similarity, or treating `agrees` as sufficient would weaken the buyer safeguard.

Required repair: improve the observation contract and its input semantics prospectively, or use the already-existing visual observation method before native dispatch. All historical issues and requested-inspection obligations remain intact. A repair must establish the whole buyer block, not merely produce fewer warnings.

### 2. The native table proof rejects common document layouts

`tableSupported` in `native-party-atom-billing.ts` requires selected body baselines to be consecutive array entries directly after the header, and totals directly after the final body entry. Every body baseline must occupy at least two detected header columns. Those conditions are stronger than ordinary invoice structure.

The diagnosed source contains description continuation lines with one native anchor and totals interleaved with a neighbouring shipping block. Its body selection also disagrees with catalog array order. The independent synthetic probe calls the actual exported source functions and reproduces rejection for continuations, interleaved totals, and their combination, while an ordinary simple table passes. It also preserves rejection of a competing client block. The native catalog can be structurally inspectable yet unable to satisfy downstream proof.

Sorting IDs alone cannot resolve single-column continuation ownership or two independent blocks sharing/interleaving baselines. Dropping those lines, widening numeric tolerances, or simply removing the two-column condition would also remove protection against hidden recipient information.

Required repair if native remains the selected method: a complete, bounded source-layout proof that distinguishes a priced row from its description continuation and accounts for adjacent blocks separately. The design must retain all source items, their original IDs, column ownership, row grouping and residual coverage. Unsupported structure remains indeterminate. There is currently no proved source-only classifier that safely excludes every problematic catalog before dispatch.

The earlier probe is retained at `.local/direct-deepseek-high/geometry-probe/`. It proves specific incompatibilities; it does not prove a replacement algorithm.

### 3. The prepared visual route has an additional deterministic compatibility gap

I ran a new synthetic probe against the current source at `a0a4258`:

| Synthetic field, against the same evidenced date | `invoiceFramesAgree` | `neutralInvoiceMetadata` |
| --- | --- | --- |
| `Date : 01/09/2026` | true | true |
| `Date facture : 01/09/2026` | true | false |
| Different date | false | false |
| Impossible date | false | false |
| Matching date followed by another client field | false | false |

`visual-source.ts` understands a complete `Date facture` field; `visual-billing.ts` does not recognize it as neutral invoice metadata. A visual observation preserving that field can consequently fail an issuer/ancillary-panel check. The new visual-mode positive fixture uses the simpler date form, so its green result does not cover this mismatch. This is an offline compatibility defect, not proof that it alone caused the deployed native failure.

Required repair: share the complete evidenced-date grammar between those readers. Consume the whole literal field and require agreement with the invoice date. Preserve rejection of appended roles/names, mixed cells, impossible dates, foreign invoice references and unreadable fields. Audit the existing visual path against measured originals before spending money on it; do not assume the flag fixes all native failures.

The new probe is `.local/delivery-research-20261001/date-metadata-probe.cts`; it checks ten assertions using synthetic text and no external service.

### 4. The model is being asked to reason through an unnecessarily large page-proof task

A retained successful native request for one page reported **33,057 input tokens, 23,786 completion tokens, including 22,200 reasoning tokens**, to return 4,976 characters of JSON. Its 69-atom, 48-baseline catalog compactly reserializes to about 68 KB. Repeated baseline text/geometry and residual item geometry are substantial parts of that input. A different native request consumed the full 24,000-token completion allowance in reasoning and returned no JSON.

DeepSeek's current official documentation confirms that `deepseek-flash` supports user-message images in the exact inline `image_url` form used by the app. Images are internally resized, with a documented maximum of 1,024 tokens per image. The measured image was 893 × 1,264 pixels. Most of this request's token load therefore came from text/catalog content. Raising image resolution alone would not address that load. [DeepSeek vision guide](https://api-docs.deepseek.com/guides/vision/)

The service supports low/high/max thinking and disabling thinking. Temperature has no effect in thinking mode. The current approved application profile is High, and no profile change was made here. Low or no reasoning is a future explicit option for narrow extraction tasks, consistent with the original plan's preference for transcription without reasoning. The app currently accepts only High/Max, so this would require a reviewed profile extension as well as a decision; it is not a silently activated fallback. [DeepSeek thinking guide](https://api-docs.deepseek.com/guides/thinking_mode/)

Required repair: first reduce the task to evidence selection and literal observations with code owning arithmetic and source validation. The existing visual route already avoids sending the large native catalog to the party observer. If native selection is still needed, provide text once, short IDs and a compact relationship projection while retaining the full catalog and exact bindings on the server. Do not remove source coverage to meet a token target. A smaller prompt is a hypothesis to qualify, not a new acceptance result.

JSON-object mode is already configured correctly. DeepSeek documents possible empty content and truncation; HTTP 200 alone is insufficient. Current rejection of incomplete/malformed results should remain. Responses JSON Schema can constrain shape, but would not resolve buyer roles or geometry and is not the first repair. [DeepSeek JSON-output guide](https://api-docs.deepseek.com/guides/json_mode/), [Responses API contract](https://api-docs.deepseek.com/api/create-response/)

### 5. Financial completeness and conversions remain separate gaps

The other completed local purchase retained financial issues and incomplete reconciliation, in addition to its buyer-proof failure. The local version of the deployed sentinel also withheld an unestablished base quantity, while the later deployed version established its conversion. The third purchase timed out before final assessment. A visual-party change cannot, on its own, establish missing quantities, reconcile an incomplete financial response or recover a timed-out document.

Required diagnosis: compare already-measured financial observations to their original source spans privately, without opening numeric scorer answers or reasoning content. Identify which quantity/unit/pack, column, charge or total is absent, conflicting or wrongly associated. Distinguish a printed missing conversion from a recoverable extraction omission, a real unresolved concern from an explanation, and a code calculation defect from a bad observation. Keep source-specific findings in a private audit and reproduce their shapes with synthetic quantities/prices before a focused repair.

The integrator must resolve any demonstrated recoverable financial/quantity/reconciliation defect before approving the whole five-source run. Preserve null quantities and unknown pack sizes, code-owned decimal calculation, printed net/gross distinctions and reconciliation gates. A diagnostic replay or idealized buyer observation may isolate the remaining blocker, but neither establishes fresh AI accuracy. Do not turn a matching invoice total into evidence of a quantity or silently use an older good price.

### 6. Cloud observability does not establish the actual provider workload

The deployed check has unknown provider-call count, token usage and stage duration. Its conservative cloud hold is valid accounting, but it is not an observed request count. The latest local unknown attempt settled its client operations quickly; this does not establish zero remote inference or zero billing.

The adapters currently discard successful envelope usage when returning parsed observations. Status failures become generic extraction errors and body cancellation intentionally avoids logging private provider text. The result is privacy-safe but too coarse to distinguish server errors, response truncation, JSON-schema failure, source-proof failure and an overall deadline.

Required repair: allowlisted, tenant-correlated start/settle events per financial, financial-recovery, role, native-party and visual-party request. Record dispatch attempt, selected provider/model/effort, allocated transport budget at dispatch, elapsed milliseconds, HTTP status if observed, allowed finish category, response byte count, and validated numeric usage when supplied. The allocated budget distinguishes a provider running slowly from a stage started near the overall deadline. Use `unknown`/absent when information is unavailable. Keep raw prompts, bodies, invoice text, headers, keys and reasoning content out of application logs. Diagnostics must not enter model schemas, business fingerprints or price evidence, and diagnostic failure must not change assessment.

This belongs beside the existing `server-log.ts` runtime allowlist. It does not require a new monitoring platform or rebuilding the evaluator.

### 7. Retrying transport and correcting extraction need separate policies

Direct DeepSeek documents server error/overload statuses as retryable after waiting. That documentation does not establish the origin of the earlier OpenCode Go failures; their response bodies and upstream attribution remain unknown. [DeepSeek error codes](https://api-docs.deepseek.com/quick_start/error_codes/)

The application already has durable task retries: `network` and `timeout` use up to three attempts with persisted backoff, while access/quota denial suspends work. Claims and commits are fenced by leases. Adding another independent transport retry loop would multiply hidden provider calls. Keep the existing durable queue as the retry owner. A client timeout remains an unknown remote outcome; a retry must count as another dispatch, and only a current valid lease may commit its complete result. Schema/truncation/source-proof failures must not become an endless retry cycle.

Reliability means a durable, visible terminal result or bounded later retry. It cannot mean that every upstream request is guaranteed to return HTTP 200.

## Refactoring patterns that actually fit

These are applications of current TypeSafe cookbook patterns to this repository, not a recommendation to add a mandatory Jev dependency.

| Pattern and primary source | Application here | Boundary to preserve |
| --- | --- | --- |
| [Pre-parsed value extraction](https://docs.typesafe.ai/cookbooks/pre_parsed_value_extraction_cookbook) | Code discovers candidate numeric/source spans; AI chooses their role/ID; code copies the selected printed value and normalizes decimals/units | Candidate recall must include every relevant cell; a selector cannot recover an omitted span |
| [Structure recovery](https://docs.typesafe.ai/cookbooks/autoformat) | Keep source line IDs and let narrow judgments identify continuation/grouping; code assembles the original spans | Invoice columns and scope boundaries need their own validated rules; memo-demo thresholds are not invoice thresholds |
| [Parallel questions](https://docs.typesafe.ai/cookbooks/parallel_questions) | Batch independent role/field questions over shared evidence instead of repeatedly retranscribing the same invoice | Dependent questions still need separate stages; real latency/usage must be measured |
| [Citation checks](https://docs.typesafe.ai/cookbooks/citation_check) | Verify that a selected source span supports the claimed field, including its column heading and complete buyer context | A valid quote or high model confidence cannot replace whole-source coverage |
| [Confidence guidance](https://docs.typesafe.ai/confidence) | Express uncertainty explicitly and evaluate thresholds on labelled outcomes | Concentrated probabilities do not establish a correct invoice price or permission to admit it |

The current native atom adapter already follows part of this approach by selecting existing IDs. The fragility lies in duplicated context, an overly demanding table proof, and ambiguous uncertainty channels. A useful refactor should shrink those responsibilities rather than add another general-purpose extraction chain.

For any future observation-contract change, separate structured unresolved concerns from routine explanatory notes. Unknown concern codes and legacy opaque issues continue to block. Global concerns (wrong buyer/kind, source binding, conflicting invoice frame, unreconciled totals) remain global. A missing line conversion may be line-local only under an explicit versioned contract with tests; never reinterpret old free-text issues as local automatically.

## Vercel, Hetzner and a worker boundary

| Option | Benefit for this project | What it cannot fix | Decision |
| --- | --- | --- | --- |
| Keep Vercel web + existing bounded worker | Reuses qualified auth, rendering, private retrieval and deploy tooling | Native proof/JSON semantics; unobserved provider failure cause | Immediate default |
| Vercel web + Hetzner document worker | Persistent process for backlog draining and local PDF/OCR libraries; independent deployment of expensive work | Still needs correct extraction contracts and explicit job deadlines | Preferred extension if sustained processing/OCR needs it |
| Whole application on Hetzner | Full control of web and worker runtime | Same code defects; adds DNS/TLS/auth-origin and release/restore work | Defer unless operating one host is a separate priority |

Vercel now documents up to 30-minute Node/Python functions for eligible Pro/Enterprise teams; above 800 seconds is a Fluid Compute beta. This project's eligibility was not verified. More importantly, the application imposes its own 180-second financial, 120-second party and 240-second overall extraction caps, a 280-second lease/drain window and a 300-second route maximum. Those caps remain if the same code runs on Hetzner. The latest deployed attempt finished inside them. [Vercel's 15 June 2026 duration announcement](https://vercel.com/changelog/vercel-functions-can-now-run-up-to-30-minutes)

`after()` is tied to the server/platform execution lifetime; the durable PostgreSQL task is the recovery mechanism. Self-hosted Next.js supports `after`, but graceful shutdown and a reverse proxy become operator responsibilities. A persistent worker should claim existing `v2_import_task` rows and reuse `processNextImport`/`drainImports`, not introduce Redis or a second queue solely to move hosting. Start with one document at a time and measured concurrency. [Next.js after reference](https://nextjs.org/docs/app/api-reference/functions/after), [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting)

A hybrid worker can keep Neon and private R2 as the durable stores, so Google callback URLs and browser sessions stay on the existing web origin. The existing Node operator runner is `apps/mercurial/scripts/import-mercurial.ts`; it drains until idle/suspended and exits. A continuously supervised worker needs controlled wake-up, stop-claiming on shutdown, bounded cancellation, lease recovery and observable health. An EU x86-64 host simplifies reuse of the existing Linux/native dependency assumptions. Select RAM/CPU from measured document-worker peak usage; no server SKU or cost has been qualified here. [Hetzner locations](https://docs.hetzner.com/cloud/general/locations/), [architecture constraints](https://docs.hetzner.com/cloud/servers/faq/)

Hetzner disk snapshots do not include attached volumes, and a VM snapshot does not establish restore of external Neon/R2 state. Keep application recovery, database restore and private-original recovery as distinct checks. [Hetzner backup/snapshot documentation](https://docs.hetzner.com/cloud/servers/backups-snapshots/overview/)

## When Docling is justified

Docling provides tables, hierarchy, bounding boxes and provenance in its document model. It is an appropriate candidate for the demonstrated continuation/column/block problem. It is not, by itself, a buyer or normalized-price authority. [Docling document model](https://docling-project.github.io/docling/concepts/docling_document/)

The repository already has a pinned CPU-only Docling + independent Tesseract service under `services/mercurial/invoice-evidence`. It is **shadow-only** and its old results retain a permanent valuation veto. Do not promote those jobs or clear their pipeline marker. A prospective live evidence adapter would require a separately reviewed source contract; it can reuse the engines while keeping shadow data and decisions separate.

Three concrete integration details need attention before reuse:

1. `canonical_docling` currently retains table row/column starts and cell bounds but omits cell spans/end offsets and some hierarchy. Merged headers and multi-line ownership need that information preserved in a new source representation.
2. In the independent OCR channel, `column` is Tesseract `word_num`, not an invoice table-column index. Those words cannot be consumed as established financial cells without layout reconstruction.
3. The service has a 65-second child deadline and offline prefetched models. Moving it to a VM does not remove that bound or qualify cold-start memory/latency.

Docling exposes accurate table recognition, cell-matching controls and offline model preparation. Its native-parser-only pipeline explicitly omits layout/table/OCR models. Use the actual pinned APIs and preserve original provenance; do not solve merged cells by silently switching to predicted text. Full-page OCR is an option for scans and needs separate qualification. [Docling advanced options](https://docling-project.github.io/docling/usage/advanced_options/), [document types and provenance](https://docling-project.github.io/docling/reference/docling_document/), [full-page OCR example](https://docling-project.github.io/docling/_generated/examples/full_page_ocr/)

Suggested boundary if this extension becomes necessary:

```mermaid
flowchart LR
  A[Web: Gmail / PDF upload] --> B[Private R2 original]
  A --> C[Existing PostgreSQL task]
  C --> D[Bounded document worker]
  B --> D
  D --> E[Source blocks / cells / native and OCR provenance]
  E --> F[Small AI role / span selections]
  F --> G[Code: source coverage, buyer, units, totals]
  G --> H[Complete fenced commit]
  H --> I[Mercuriale]
  I --> J[Copied inventory prices / immutable Excel]
```

This is an optional future worker boundary, not work started during research.

## Delivery sequence and exit gates

1. **Review the prepared visual-mode commit and fix the demonstrated visual metadata incompatibility.** Audit buyer, issuer, address formatting and complete native cross-checks against already-measured originals. Keep all current rejection tests. No live call is needed for this phase.
2. **Add stage diagnostics without changing provider bodies or retry policy.** Reproduce HTTP, body, truncation, malformed schema and timeout cases using fake transport. Prove usage/status/dispatch accounting stays separate from observation validity.
3. **Complete a source-layout and financial-observation audit in parallel.** Account for the separate local quantity/reconciliation gaps and deliver synthetic counterexamples plus a bounded ownership design. Use the layout extension only if the smaller visual route cannot provide complete valid proof. Do not implement a general Docling integration speculatively.
4. **Integrate one candidate.** The integrator owns shared contracts, extraction entry, worker wiring, environment changes and publication. Independent reviewers must gate it. Build and deployment packaging checks are still required for changed source.
5. **Qualify one sentinel before a whole batch.** After a new explicit cumulative live allowance, select the source whose previous deployed financial fields/conversion passed and whose sole parent blocker was buyer proof. Use the ordinary authenticated Preview workflow. If no correct usable price results, stop and retain diagnostics; do not spend the rest on equivalent runs or switch models automatically.
6. **Finish the frozen acceptance and real-price journey if the sentinel succeeds.** Every independently priceable line must pass (4/4), both exclusions must pass (2/2), no wrong price may be admitted, and missing/unconvertible lines must remain visible. Then exercise the prepared isolated inventory save/reload and independently verified Excel. Preserve real stock and all historical measurements.
7. **Publish reviewed work truthfully; promote only an accepted candidate.** A reviewed candidate may be pushed/deployed for qualification with an explicit unqualified status. Publish a sanitized tracked tree using the existing release procedure, not the private integration history. Promote only after business/journey gates, then recheck the stable origin's real auth/Gmail/private originals. Document broader-corpus/production follow-ups separately.

Acceptance tools are already prepared in `.local/direct-deepseek-high/journey/`. Their old score is a consumed failure, not a rerunnable success gate. New source needs a new versioned binding/receipt; preserve the old manifests, consumed markers and all holds. Do not reset attempts or erase old indeterminate assessments to manufacture a fresh test.

## Remaining production work

After Preview acceptance: create/confirm the separate Production Google web client and both HTTPS callbacks; configure a migrated Production database, production-scoped R2 credentials and the accepted durable provider profile/key; preserve Gmail token encryption when retaining connections; verify cron authorization, restore and rollback; qualify a genuinely independent broader set, including scans, merged/continuing rows and multiple invoices/pages. David's inventory/Excel acceptance remains a separate human milestone.

Collected PDFs are not processed prices. The older recorded mailbox snapshot had 1,372 private documents and a substantial queue; that was not a fresh read during this research. Plan a bounded backlog run with measured request/token throughput only after correctness passes. Do not assume that five documents or synthetic rendering establishes scan/corpus accuracy.

## Decisions, uncertainties and things to avoid

- **Decision:** use the existing visual path as the first recovery candidate. **Uncertainty:** it has not been real-qualified and its complete-source grammar needs the demonstrated repair. **Cost if wrong:** reviewed offline work, followed by a stopped sentinel rather than another full blind batch.
- **Decision:** retain the same direct Flash High profile for implementation. **Uncertainty:** narrower tasks may benefit from Low/no thinking; that requires an explicit later profile choice and a new measured result. **Cost if wrong:** slower processing; never silent model/effort changes.
- **Decision:** keep Vercel for immediate delivery and reuse the existing queue. **Uncertainty:** sustained OCR/backlog load may justify a VM worker. **Cost if wrong:** an additional isolated worker deployment, without rewriting the web/data layers.
- Preserve the earlier three operational rulings in the existing SDD progress ledger: lossless guarded test restoration, versioned pre-live source binding, and explicit pre-dispatch proof-method selection. This report does not amend those actions or their evidence.
- No further provider shootout, larger token cap, after-failure visual bypass, confidence-only admission, broad regex stripping of buyer lines, automatic issue clearing, new queue framework, whole UI/database rewrite or mass replay of the private corpus is part of this immediate plan.

The implementation plan and copyable agent briefs are in `docs/superpowers/plans/2026-10-01-invoice-delivery-recovery.md` and `.local/delivery-research-20261001/agent-prompts.md`. The human requested this research and will launch the agents; none were launched by the researcher.
