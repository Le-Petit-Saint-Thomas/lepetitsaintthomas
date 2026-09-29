# Review finding provenance

## Problem and intended behavior

Extraction currently appends application review messages to the provider's
`invoice.issues`. Assessment then treats every such string as a financial
uncertainty. A missing buyer role therefore makes correct arithmetic look
incomplete, and the stored observations cannot distinguish model uncertainty
from a later application decision.

Keep provider issues verbatim. Store current server review findings separately,
with explicit eligibility or financial scope. Assessment recomputes those
findings from the current observation and trusted configuration; stored findings
are an audit snapshot, never permission to admit a purchase or a price.

This is the first bounded part of the extraction architecture repair. It does
not make uncertain parties eligible. The follow-on design is source selection:
code retains native PDF spans and a model selects references instead of
regenerating critical names and addresses. The TypeSafe
[pre-parsed extraction cookbook](https://docs.typesafe.ai/cookbooks/pre_parsed_value_extraction_cookbook)
describes that pattern. Native spans alone cannot prove complete or visible
party panels; that follow-on requires a separate design and qualification.

## Contract

- Add optional server-owned `reviewFindings` to extracted invoices, containing
  `code`, `message`, optional `lineId`, `blocksInvoice`, optional `evidence`, and
  `scope: "eligibility" | "financial"`. Preserve the existing review codes.
- Document, buyer/seller role, payment-role and identity-presence findings have
  eligibility scope. All financial/body/line findings have financial scope;
  the existing `blocksInvoice: false` keeps local quantity/basis findings local.
- Extraction attaches the current findings without appending any derived
  message to provider issues. Assessment refreshes the audit snapshot and uses
  only recomputed findings for decisions.
- Existing eligibility rules remain authoritative. Unresolved, excluded,
  personal and ambiguous buyers cannot produce ready prices.
- Provider invoice/line issues still veto financial readiness. A blocking
  financial finding also prevents matched/ready results even if sums happen
  to match. Arithmetic contradictions remain mismatches. Local quantity or
  basis uncertainty continues withholding only the affected line.
- Old stored invoices lacking the new field remain readable. Never remove
  old strings from `issues`, even when they equal a known review message:
  their original provenance cannot be established retrospectively.
- The provider response schema rejects this server-owned field. Omit it from
  generated JSON schema and prompts. Keep outgoing recovery findings projected
  to their previous shape so the added scope does not alter request bytes.
- Preserve financial observations, source context and role audit. No database
  migration, new model, new retry, changed limits, admission-policy relaxation,
  provider call or existing business-data mutation is part of this repair.

## Verification

Exercise the real extraction and assessment functions with synthetic invoices:
unresolved billing with matched arithmetic; successful role recovery; a source
financial contradiction whose numeric sums match; genuine provider issues;
an incomplete unit on one of two rows; forged/stale stored findings; old stored
issues; and provider attempts to inject review metadata. Provider request
serialization must remain unchanged. Run focused tests, the complete disposable
database suite, typecheck, build and deployment verification. Replaying already
captured outputs is optional, offline and diagnostic only; it is not a new
real-corpus qualification.
