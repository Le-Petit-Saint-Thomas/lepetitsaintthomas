# Quantity-null financial request contract

## Purpose and decision

The original Mercurial plan retains an identified row with a blank normalized price when its quantity or unit cannot be established. Current deterministic code already keeps missing quantity/unit findings local to that row. An additional opaque provider issue remains a whole-invoice veto. The shared financial prompt currently asks for both null fields and issues for every unresolved field, making duplicate representation likely.

Clarify the actual shared financial SYSTEM used by ordinary inference and canonical financial recovery. Use the existing nullable fields for a missing quantity/quantityUnit alone, without an additional opaque issue for that same absence. Preserve every additional or unclassified uncertainty. This is a request-contract change; it does not establish model adherence or source completeness.

Alternatives were reviewed: provider-authored issue scopes would add a trusted classification boundary; postprocessing strings would reinterpret unresolved observations. Neither is part of this change. No financial proof or HT-column grammar is introduced.

Independent prospective review approved this integrated direction and identified conflicting blanket wording; see the private review artifact recorded in the execution ledger. A paragraph inserted without qualifying those existing instructions is insufficient.

## Binding requirements

- Keep the complete row, its IDs, evidence and all printed amounts. An unestablished quantity/quantityUnit remains null; never infer it from prices, arithmetic, customary packaging or trusted identity.
- The null-only exception covers missing quantity/quantityUnit alone. It excludes conflicting observations, uncertain measurement/conversion roles, incomplete packaging, uncertain asserted price bases, amounts/tax roles, omitted or mixed rows, acquired-item roles and party identities.
- Every additional or unclassified source uncertainty stays in issues, including uncertainty about whether only the quantity fields are missing. Matching totals cannot resolve a source uncertainty.
- Qualify the existing universal instructions to explain unresolved fields in issues. Preserve the existing optional-price-basis exception under its existing conditions and the instruction against copying recovery findings into observations.
- Returned or loaded opaque invoice/line issue strings remain unchanged through parsing and assessment. There is no string classifier, deletion, scope flag, migration or historical-result rewrite.
- Existing canonical recovery may produce new observations when it rereads the source. This prompt change does not promise a union of all issue strings from every historical attempt; it does not alter that recovery policy.
- Both ordinary and financial-review requests must receive the same canonical rule in the real provider SYSTEM. Do not introduce a separate recovery policy or an unused helper.
- Keep the strict nullable schema, omitted server-only fields, source/evidence rules, Flash enabled-Max profile, JSON format, cancellation/deadlines, dispatch limits and response byte caps. Keep the existing outgoing SYSTEM size limit of 22,500 bytes and schema limit of 8,500 bytes; integrate concise wording rather than increasing the caps.
- Review, reconciliation, assessment, quantity conversion, product identity, party proof and pricing gates remain unchanged. Missing-quantity rows stay unpriced; a sibling follows its own existing evidence and complete-invoice gates. Generic Montant does not become HT proof.
- Use only synthetic fixtures and mocked transport. No credential, original/corpus/holdout, database, provider request or historical reassessment belongs to this work.

## Verification and limits

The new RED is an actual outgoing-request test: the current SYSTEM lacks the specific null-only rule and retains conflicting blanket issues instructions. Capture ordinary and canonical financial-review requests through the real adapter with fake fetch. Verify coherent rule delivery, shared SYSTEM and unchanged transport/schema/source boundaries. Do not use a prose hash or a mock that returns different model answers based on a sentence.

Existing extraction/assessment behavior is characterization, not new behavioral RED: a completely eligible, reconciled synthetic invoice can retain a quantity-null row while an independently sound sibling prices. Verify meaningful missing coverage only: exact raw data through inconclusive recovery, returned opaque strings and parsed legacy strings remaining global, and provider strings resembling server review findings remaining opaque. Keep current arithmetic, HT-role and eligibility negatives.

Offline tests prove request delivery and deterministic policy preservation. They cannot prove that a live model follows the new rule, that a real invoice is complete, or that a previous failed extraction succeeds. Any later real measurement retains separate frozen scope, budget, reference denominators and immutable prior evidence.
