# lpst-automation: agent notes

What the code does not say by itself. The README says what the package is and how to run it.

- **Never call Make from a test, CI or a session without the owner.** The tests use the stand-ins in `make/test-support.ts`; `make:push --apply` changes the scenario that issues customers' gift cards.
- **Never write `designer.samples` anywhere**: they are customers' payments. `stripSamples` runs on every read; `secrets.test.ts` fails on a committed file that holds them, or an address other than admin@ and contact@lepetitsaintthomas.com.
- **`live.fixture.json` is Make's state, not the source.** Only `make:pull --write-fixture` and `make:push --apply` write it; editing it by hand defeats the check that refuses to overwrite edits made in Make's editor.
- **The JSON beside each scenario is byte-exact** (oxfmt ignores it, `.gitattributes` keeps its line endings). The emails are `lpst-emails` templates rendered with Make expressions for values: a value is a bare `{{module.field}}` (React escapes quotes and `&`), formatted by an earlier variable module when it needs to be. The fixture refers to each email by its sha256.
- **A change Make does not have yet is listed in the scenario's `unpushed.ts`**: the round-trip test allows those differences from the fixture and no other. Empty the list in the commit that brings the fixture refreshed by `make:push --apply`.
- **Module ids are Make's**: later modules read earlier ones' output by id (`{{16.data.giftId}}`). A new module takes an unused id.
