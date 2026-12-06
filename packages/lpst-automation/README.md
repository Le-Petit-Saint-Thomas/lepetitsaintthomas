# lpst-automation

The restaurant's Make (make.com) scenarios, written in TypeScript and kept in step with Make through its official SDK ([`@makehq/sdk`](https://www.npmjs.com/package/@makehq/sdk)) and Effect. One scenario so far: **Le Petit Saint Thomas - PayPal Gift Card** (scenario 3762815, team 566079, `eu1.make.com`).

The TypeScript is the source. Make is where the scenario runs, and the scripts compare the two, show the differences, and write the TypeScript to Make when asked to.

## What the gift-card scenario does

1. **PayPal IPN** (`paypal:HookNewNotification`): a payment on lepetitsaintthomas.com reaches Make's PayPal webhook.
2. **Decode the name** (`POST https://api.lepetitsaintthomas.com/make/decode-name`, no authentication): PayPal's Latin-1 names, made readable.
3. **Issue the card** (`POST https://api.lepetitsaintthomas.com/gift-card`): authenticated with the key in Make's keychain, answers the card's `giftId`. Not idempotent: never replay a customer's run.
4. **Validity date in French** (a variable), then **parse the IPN's JSON** for the box bought.
5. **Add a row** to the "Inventaire commande bon cadeau" spreadsheet.
6. **Write the card** from the "bonCadeauTemplate" document into "GenerationBonCadeau", then **export it as a PDF**.
7. **Email it** to the buyer from contact@lepetitsaintthomas.com, the PDF attached.
8. **Write out the amount and the payment's date** (two variables), then **email the restaurant** (admin@lepetitsaintthomas.com) the card's number, the box, the amount, the payer, the dates, PayPal's transaction number and a link to the orders sheet, the PDF attached.

Both emails are [`lpst-emails`](../lpst-emails) templates (`giftCardEmail`, `giftCardNoticeEmail`), rendered when the TypeScript is compiled with Make expressions for values (`{{16.data.giftId}}`): Make fills them in when it sends each email. React escapes quotes, `&`, `<` and `>`, so a value is a bare `{{module.field}}`; a value that needs formatting (a date, an amount) is written out by a variable module before the email, as #11, #17 and #18 do. `bun nx run lpst-emails:dev` previews both with sample values.

## Layout

| Path | What it is |
| --- | --- |
| `make/scenarios/gift-cards/scenario.ts` | The scenario: each module with its URL, body, expressions and the ids of what it uses in Make |
| `make/scenarios/gift-cards/unpushed.ts` | The changes the TypeScript makes that Make does not have yet: the only differences from the fixture the round-trip test allows |
| `make/scenarios/gift-cards/editor.json` | The editor's metadata for each module, by module id: positions on the canvas, labels, field specifications. Make's editor needs it; nothing runs on it |
| `make/scenarios/gift-cards/live.fixture.json` | What Make last answered, samples removed, each email as a reference to its sha256. Written by the scripts, never by hand |
| `make/unpushed.ts` | Applies a scenario's unpushed changes to its fixture, for the round-trip test |
| `make/modules.ts` | Builders for the module kinds the scenario uses |
| `make/compile.ts` | Scenario → the blueprint Make stores (the SDK's `Blueprint` without its scheduling and interface) |
| `make/client.ts` | The Effect service over the SDK: read a scenario's blueprint, update a scenario |
| `make/commands.ts` | What pull, check and push decide; `make/pull.ts`, `check.ts`, `push.ts` are the scripts |

Editor metadata is kept apart so the scenario reads as what it does. The designer positions are not generated: Make's are irregular, and the round-trip test holds them as they are.

## What lives in Make, not here

These are referenced by their numeric ids in `scenario.ts`, and stay in Make:

- **The connections** to Google (Sheets and Docs), Google Drive and Gmail, all as admin@lepetitsaintthomas.com: their tokens never leave Make.
- **The keychain entry** "LPST gift-card backend": the API's `GIFT_CARD_API_KEY` (`packages/lpst-infra/README.md`, "Gift cards and Make"). The key is never in this repository.
- **The data structures** "Decoding Name DS" and "Gift Card DS", which describe the two API calls' bodies.
- **The PayPal webhook** ("My paypal webhook") and its address, which PayPal posts to.

A new connection or keychain entry is created in Make's editor, and its id is then written in `scenario.ts`.

## A Make API token

The scripts read `MAKE_API_TOKEN` (and `MAKE_ZONE`, `eu1.make.com` by default). The owner creates the token in Make → Profile → API access, with the scopes `scenarios:read` and `scenarios:write`, and keeps it in the vault. It is never committed, and the scripts never print it.

## Running

From this folder, the token in the environment:

```sh
bun run make:check                   # exits 1 when Make differs from the TypeScript
bun run make:pull                    # prints how Make differs from the TypeScript
bun run make:pull --write-fixture    # ... and records Make's state in the fixture
bun run make:push                    # prints what --apply would write
bun run make:push --apply            # writes the TypeScript to Make
```

- **The editor's samples are never kept.** Make stores the bundles of the last runs in each module's `metadata.designer.samples`: customers' names, addresses and payments. Every read strips them before comparing, printing or writing anything.
- **Changing the scenario**: edit the TypeScript and list the change in the scenario's `unpushed.ts` (a field that changes, with what the fixture holds there; a module that is added), which keeps the round-trip test passing until the change is in Make. Run `make:push` to see what it would write (exactly the unpushed changes), then `make:push --apply`. The fixture is refreshed from Make afterwards: commit it with `unpushed.ts` emptied.
- **Someone edited in Make's editor**: `make:check` fails, and `make:push --apply` refuses, since Make no longer matches the fixture and writing would lose those edits. Run `make:pull` to see them, bring them into the TypeScript, then `make:pull --write-fixture` and commit. `--force` overwrites them instead.
- Make may answer a blueprint in a slightly different form than the one written (a field it fills in by itself). `make:check` after a push says so; bring the difference into the TypeScript, or into `editor.json` if it is the editor's.

Nothing in CI calls Make: there is no token there.

## Tests

`bun nx run lpst-automation:test` runs without the network, against a stand-in for Make:

- **Round trip**: the TypeScript compiles to exactly the blueprint and scheduling in `live.fixture.json`, the emails resolved by their sha256, once the changes in `unpushed.ts` are applied to it. It fails when the TypeScript changed and the change is neither pushed nor listed, when Make changed and the change was not brought here, or when a listed change is in the fixture already. A dry-run `make:push` against Make as the fixture has it must show exactly the listed changes.
- Samples are stripped wherever they are; check, pull and push decide as described above; no committed file or compiled blueprint holds anything that looks like a credential, or an address but the restaurant's own.

## The SDK

`client.ts` uses `new Make(token, zone)`, its `fetch` for `GET /scenarios/{id}/blueprint` (the SDK's `blueprints.get` reads the same route but drops the blueprint's version), and `scenarios.update(id, { blueprint, scheduling })`, both sent as JSON text. The SDK offers no optimistic-concurrency check on update, so `make:push` reads Make again just before writing; an edit made in Make in the second between the two would be overwritten. Its `Scheduling` type lacks `maximum_runs_per_minute`, which instant scenarios have: `compile.ts` adds it.
