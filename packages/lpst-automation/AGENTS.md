# lpst-automation: agent notes

What the code does not say by itself. The README says what the package is and how to run it.

- **Never call Make from a test, CI or a session without the owner.** The tests use the stand-ins in `make/test-support.ts`; `make:push --apply` changes the scenario that issues customers' gift cards.
- **Never write `designer.samples` anywhere**: they are customers' payments. `stripSamples` runs on every read; `secrets.test.ts` fails on a committed file that holds them, or an address other than admin@ and contact@lepetitsaintthomas.com.
- **`live.fixture.json` is Make's state, not the source.** Only `make:pull --write-fixture` and `make:push --apply` write it; editing it by hand defeats the check that refuses to overwrite edits made in Make's editor.
- **`email.html` and the JSON beside each scenario are byte-exact** (oxfmt ignores them, `.gitattributes` keeps their line endings): the fixture refers to the email by its sha256.
- **Module ids are Make's**: later modules read earlier ones' output by id (`{{16.data.giftId}}`). A new module takes an unused id.
