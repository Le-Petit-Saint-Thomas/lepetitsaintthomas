# Mercurial V2 extraction evaluation

Run the independent scorer against the real `extractInvoices` and `assessInvoice` implementations before accepting imported prices. The scorer lives in `apps/app/lib/evaluation-v2.ts`; its entry point is `apps/app/scripts/evaluate-v2.ts`. Only synthetic examples are committed in `tools/mercurial-v2-evaluation/`.

## Private reference history and buyer correction

The ignored `apps/app/.local/corpus-v2` directory preserves the first, immutable reference manifests and their PDF hashes. The original initial set has 15 PDFs and 39 transcribed product lines with 117 printed numeric fields. The original 30-PDF holdout had 77 lines and was measured once; it must be treated as reviewed, not blind. Those manifests, their checksums and the first measured outputs remain unchanged.

The user subsequently confirmed that only invoices billed to **Le Petit Saint Thomas** or **SARL Le Petit Saint Thomas** are restaurant purchases. A personal buyer, an unapproved composite business/person identity, or another company is not an accepted buyer identity. A separate, explicitly labelled contact under an exact restaurant buyer does not change the buyer. Exact rejected identities and their source evidence remain in the private audit. The post-measurement, human-audited version is stored in ignored `apps/app/.local/corpus-v2-identity-corrected`. It retains the 15 initial PDFs and all 39 original line transcriptions separately from admission: the corrected initial reference has one unambiguous purchase invoice, nine excluded documents and six indeterminate documents. The corrected version of the original holdout is labelled **reviewed** and has six unambiguous purchases, 17 excluded documents and seven indeterminate documents. These changes record the later identity clarification, not model output.

A **new independent validation set** was selected from 30 different source PDFs in the same archive, with no source PDF shared with either original set: 20 invoices billed to the confirmed restaurant buyer, 76 product lines and ten excluded documents. Five of the purchases are image-only raster derivatives of original archive invoices; their parent hashes and rendering method are recorded privately, and absence of a text layer was verified. Its reference and PDF checksums were frozen before its first V2 model call. The original pages, buyer evidence, names, numeric answers, page images, hashes and reports stay ignored in `.local` and must never be committed or sent to extractor development before first measurement.

The first untouched replay of that new 30-PDF set **failed**: 71/76 lines found, 195/227 printed numbers correct, 13 prices counted as incorrectly admitted, one document counted as an excluded purchase admission, and zero structural extraction failures. The preserved first report is a measurement against the original frozen reference, not an adjusted score. Independent visual audit then found both real pipeline errors and reference/scorer errors. Its conclusions are recorded in the ignored audit ledger; they do not rewrite the first report.

The ignored `apps/app/.local/corpus-v2-audited-regression-v1` is a separate, versioned **informed regression** reference. Original manifests, hashes, captures and reports remain intact. The audited set contains 31 PDFs: 21 restaurant purchases, ten exclusions, 77 product lines and five image-only purchase scans. One added exclusion was an unused archive PDF visually verified as a generic tariff catalogue. Amendments record the restaurant buyer when a personal contact appears on the next line, with its physical-goods invoice retained as a purchase; an unlabelled numeric wine format no longer establishes a litre conversion or admissible price; explicit net-unit prices retain their printed precision; and multiple separately printed quantity representations are accepted as alternatives. Evidence-backed article codes or source row labels can identify rows despite OCR noise or a shared heading, while exact labels take precedence and reused codes cannot alone identify a variant. The private provenance file records every old and new value with page evidence. This set has been audited after seeing the first result and must never be called a fresh holdout.

The initial raw-transcription audit and purchase-admission scoring are distinct. The corrected-initial replay requires `--raw-reference` and scores those lines directly from `extractInvoices`, before `assessInvoice` can reject a foreign buyer. Its raw section must show 39/39 lines and 117/117 printed numeric fields to pass the original transcription target. Admission, conversions and prices remain in the separate assessed section. Assessment errors cannot erase a completed extraction's raw score.

The first corrected-initial capture, rescored without further provider calls, recovered 33/39 raw product rows and 86/117 benchmarked printed numbers, with two extractor failures. A later visual audit confirmed that one case's eleven unit-price mismatches came from selecting the printed gross-price column: the extractor labelled that column correctly and read its digits, but the benchmark's effective-price target is the separately printed net-price column. They are column-selection errors against that target, not OCR digit errors. The audit also proved two alternative package/mass quantities and one previously abbreviated row description in the raw reference. The original 39/117 raw reference remains frozen; the versioned raw correction in the audited-regression directory keeps exactly the same 39 lines and 117 printed-field denominator. Any score against it is an informed regression, not the original measurement.

At frozen application revision `6dc9257`, a later **informed** replay against the corrected initial raw reference found 39/39 rows and 117/117 printed numeric fields, but two documents still failed extraction. It therefore did **not** pass document-level acceptance. The separately audited 31-PDF regression found 26/31 classifications, admitted two excluded documents, found 73/77 lines and 215/230 printed fields, with 13/40 correct admitted prices, zero incorrectly admitted prices in that run, 63 abstentions and two extractor failures. Zero incorrect admitted prices does not offset excluded purchase admissions, missing lines or failed documents. The first untouched holdout result and these later reports remain in distinct ignored paths; neither report is replaced by a corrected reference or a scorer change.

A subsequent cached scorer-only check improved row matching against the **same** frozen `6dc9257` extraction/assessment outputs; it made no provider call and is not a new model result. It still admitted the same two excluded documents and did not meet acceptance. Extraction and scoring repairs are in progress and require independent review plus a fresh, versioned replay before any new acceptance claim.

At `c171a61` on 29 September 2026, fresh provider runs against the unchanged informed references recovered **39/39 initial raw rows and 117/117 values**, with all six original exclusion cases excluded and no extractor failures. Expanded corrected-initial classification remained 12/16, with zero admitted prices, so its classification acceptance failure is preserved. The 31-PDF regression found **77/77 rows**, 225/230 printed values, 17/41 conversions (24 absent, none wrong), and 7/31 classifications. It admitted **2/40 correct reference prices**, zero incorrect prices and zero excluded purchases, with no extractor failures and 75 row abstentions. The abstention count covers all 77 reference rows, including 37 without an expected price; it must not be interpreted as 75 lost target prices. Literal safety/recall thresholds pass, but this is not broad usefulness acceptance. The three previously noted unmarked personal/coaddressee cases remain withheld under the current user policy despite their frozen purchase labels; the references were not changed.

An independent audit recomputed both scores from the immutable captures and verified source/configuration hashes. A separate offline replay of the exact recorded provider HTTP responses reproduced both full results with zero unmatched requests and no network/provider call. This establishes replay reproducibility, not a new model measurement. All earlier reports and failed measurements remain preserved.

## Replay

From `apps/app` with Node 22, an active OpenCode Go key, and the V2 runtime dependencies installed:

```sh
node --conditions=react-server --import tsx scripts/evaluate-v2.ts \
  --corpus .local/corpus-v2-identity-corrected --set initial \
  --raw-reference .local/corpus-v2-identity-corrected/initial-raw-transcription.json \
  --buyer-name 'Le Petit Saint Thomas' --buyer-name 'SARL Le Petit Saint Thomas'
node --conditions=react-server --import tsx scripts/evaluate-v2.ts \
  --corpus .local/corpus-v2-identity-corrected --set holdout \
  --buyer-name 'Le Petit Saint Thomas' --buyer-name 'SARL Le Petit Saint Thomas'
# Informed post-audit regression only; save output to a new private path.
node --conditions=react-server --import tsx scripts/evaluate-v2.ts \
  --corpus .local/corpus-v2-audited-regression-v1 --set holdout \
  --buyer-name 'Le Petit Saint Thomas' --buyer-name 'SARL Le Petit Saint Thomas' \
  --output .local/corpus-v2-audited-regression-v1/holdout-regression.json
node --conditions=react-server --import tsx scripts/evaluate-v2.ts \
  --corpus .local/corpus-v2-identity-corrected --set initial \
  --raw-reference .local/corpus-v2-audited-regression-v1/initial-raw-transcription.json \
  --buyer-name 'Le Petit Saint Thomas' --buyer-name 'SARL Le Petit Saint Thomas' \
  --output .local/corpus-v2-audited-regression-v1/initial-regression.json
```

Use `--corpus /absolute/path/to/.local/corpus-v2-identity-corrected` when replaying from another worktree and `--output /absolute/private/path.json` to choose a report path. The default report goes into the ignored corpus directory. `--help` checks the command without loading the provider. An invalid reference/PDF checksum fails before extraction. A failed document or unmet acceptance criterion exits nonzero after writing the private report.

The scorer counts each invoice within a PDF separately and matches repeated product lines individually. It reports classification, line recall, printed quantity/unit price/net amount, converted base quantity/unit, correct admitted prices, incorrect admitted prices, abstentions and missing lines. The raw score reuses the same line matching and exact numeric comparison but has no price-admission metric. A price in the assessed section is admitted only when the invoice is accepted and the line is ready. Missing raw lines keep their printed values in the denominator, including foreign-buyer invoices. A wrong base unit or an extra ready-priced line counts as an incorrect admission in the assessed section.

The new validation threshold is no excluded purchase admission, no incorrect admitted price, at least 98% line recall, and no failed or incomplete document. Preserve its first report before inspecting its answers or adjusting a prompt. Its first run is an independent measurement, while the old holdout is available only for regression diagnosis.
