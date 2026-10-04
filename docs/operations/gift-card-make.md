# Gift-card Make authorization rollout

Prepared 2026-10-04. This is an operator handoff; the code change does not configure
Make, install a production secret, deploy an image, replay a payment or send mail.

## Verified integration and request contract

Active scenario **3762815**, team **566079**, is **Le Petit Saint Thomas - PayPal
Gift Card**. Its nine modules are 6 PayPal notification → 12 decode name → 16
backend gift card → 11 validity date → 9 notification JSON → 14 Sheets row → 7
Docs template → 10 PDF download → 8 Gmail send.

Module 16 POSTs to `https://api.lepetitsaintthomas.com/gift-card`. Keep the existing
JSON data structure, field names, parsed response and **Stop on HTTP error: Yes**:

| Field | Existing source |
| --- | --- |
| `firstName` | `{{6.payer.firstName}}` |
| `lastName` | `{{6.payer.lastName}}` |
| `paymentDate` | Existing nested replace expression over `6.raw`, with leading newline |

The observed replace expression yields the entire IPN JSON string. The backend
accepts that bounded string and extracts its string `payment_date`; it also
accepts a plain date such as `04:52:52 Oct 04, 2026 PDT`. Preserve the mapping
during this rollout. Dates must match the complete PayPal format, use a known
US timezone abbreviation or UTC/GMT, and name a real calendar date. Date
conversion and voucher days use UTC independently of the host timezone.
`paymentDate` is limited to 65,536 characters; the JSON body to 100 KiB. Names
are limited to 768 raw characters and 256 decoded characters per field; the
combined formatted customer name must fit the database's 255-character column.
Names remain Latin-1 percent-decoded and capitalized, and reject empty/ASCII
control-character values.

Authorized success stays HTTP **201**, JSON **`{ "giftId": "D04102026-2" }`**
(example code only). Module 14 voucher column, module 7 document name and
`numero_bon_cadeau`, and module 8 email content still use `{{16.data.giftId}}`.
Module 10 downloads module 7's document as `application/pdf`; Gmail attaches
`{{10.data}}` with `{{10.name}}` to `{{6.payer.email}}`.

The backend requires a dedicated `GIFT_CARD_API_KEY`: **32 cryptographically
random bytes encoded as exactly 64 lowercase hexadecimal characters**. Only
`Authorization: Bearer <token>` authenticates. Cookie, query, body and Origin
values do not. Unset/invalid configuration yields 503; missing/wrong credentials
yield 401 before JSON parsing or any gift-card repository access, including
accepted case and slash aliases. Malformed authorized input yields 400;
oversized JSON yields 413. The server-to-server route runs before browser CORS
and session middleware; unrelated routes retain those policies.

## Coordinated rollout, after explicit operational authorization

**Pre-merge gate: do not merge the enforcing backend changes into `main` until
steps 1–4 below are complete and privately verified.** Confirm that saved Make
module 16 uses the protected Authorization keychain with **Allow redirects: No**,
and that `/opt/lpst/env/backend.env` contains the same valid `GIFT_CARD_API_KEY`
for the enforcing container's first start. Record only redacted confirmation.
Merging these backend changes triggers
[`deploy-backend.yml`](../../.github/workflows/deploy-backend.yml) automatically
after CI succeeds. Its CI gate and `/health` checks do not verify the credential
pair or Make readiness; a green deployment can still break paid fulfillment
with 503/401. Credential entry is a prerequisite to merge, not a later handoff.

1. Record the current backend digest, a private export of the current live
   scenario and its enabled state. Inspect pending/incomplete executions without
   replaying them. The repository's
   `apps/website-restaurant/make/paypalBonCadeau.blueprint.json` is a stale
   six-module reference with no backend HTTP requests. **Do not import it as the
   live scenario or add a fabricated keychain ID.** The committed test fixture
   contains selected redacted mappings, not an import-ready blueprint.
2. Generate the new 32-byte token using the operator's private cryptographic
   secret generator, save it in the approved secret manager, and avoid terminal
   recording, screenshots, chat, git or ordinary Make module fields. Do not
   reuse `SESSION_KEY`, Google credentials or a payment provider secret.
3. With the operator entering the credential, edit **module 16**, HTTP V4
   **Make a request**. Set **Authentication type: API key**. Create/select a
   protected API-key keychain with these exact fields:

   | Keychain field | Value |
   | --- | --- |
   | Name | `LPST gift-card backend` (operator label) |
   | Key | `Bearer ` followed by the private token, with one space |
   | API key placement | **In the header** |
   | API key parameter name | **Authorization** |

   Keep ordinary Headers/Query free of credentials and do not map the token
   from a payment bundle. Set **Allow redirects: No**. Keep HTTPS URL, POST,
   JSON data structure, Parse response: Yes and Stop on HTTP error: Yes. Save
   the module/scenario after checking downstream mappings. This follows
   [Make's official API-key keychain instructions](https://apps.make.com/api-key-authentication-type).
   The existing backend ignores this additional header, so save this Make
   configuration **before deploying enforcement**.
4. Add `GIFT_CARD_API_KEY=<same private token>` to the private Hetzner backend
   source **`/opt/lpst/env/backend.env`**, preserving every existing secret and
   the file's restrictive ownership/mode. Templates at
   `deploy/hetzner/env/backend.env.example` and `apps/backend/.env.example` are
   placeholders only. Follow [the Hetzner runtime contract](../../deploy/hetzner/README.md)
   for a coordinated private configuration install under `deploy.lock`; avoid
   overlapping an environment edit and a rollout. Do not print the file or use
   `docker inspect`/unredacted Compose output to confirm the secret. A file edit
   alone does not replace the environment in a running container.
5. Only after the pre-merge gate is satisfied, merge the reviewed backend changes
   into `main` to start the automatic protected backend workflow/runtime, which
   deploys the reviewed digest, holds the shared lock, makes the required fresh
   encrypted database backup and checks health. Do not use Compose `down` or
   replace privileged helpers. The enforcing container must receive the secret
   on its first start. Health success alone does not prove this integration.
6. Check an anonymous POST with deliberately malformed JSON: it must return
   401 (503 means the backend key is missing/invalid). For authenticated
   validation without creating a gift card, use the operator's protected HTTP
   client and an intentionally invalid body `{}`; expect 400, not 401/503.
   Keep the Authorization header out of command arguments and logs. Do not
   submit a valid production gift-card body as a smoke test.
7. Obtain explicit authorization for a controlled Make fulfillment, including
   any payment creation/replay, production gift-card write and email recipient.
   Avoid replaying the historical customer run: this flow has no idempotency
   guard and would create another voucher and email. After an approved test,
   inspect all nine modules: HTTP 201 `giftId`, matching Sheets row, document
   title/template code, nonempty PDF with matching visible code/expiry and no
   placeholders, and Gmail attachment/name/code. Record the run ID, date and
   redacted outcomes; confirm recipient delivery separately if available.
   Only then mark post-change live fulfillment verified.

## Failure and rollback

401 means module 16's protected header and backend token disagree or are absent;
503 means backend configuration is unavailable. Fix the private keychain/env
pair, preserving **Allow redirects: No**. A 400 means malformed input, not a
payment rejection policy. Keep **Stop on HTTP error: Yes** so downstream voucher
and email modules do not proceed from a failed backend response. Inspect
incomplete executions and reconcile existing rows before any authorized retry.

If immediate image rollback is needed, restore the recorded prior backend digest
through the locked deployment mechanism. Retain the protected Make header and
private backend key: the prior implementation ignores them. That prior image
also restores the anonymous-write vulnerability, so use only a brief,
operator-approved rollback and correct the coordinated configuration promptly.
Do not remove authentication as the default recovery action.

## Evidence and remaining verification

Historical production execution **0572c269f45d40f9b929ed5bc505803b**,
2026-10-04 11:52:52 (Make UI time), completed nine operations successfully in
nine seconds. API 201, Docs template/title, downloaded PDF and Gmail send share
`D04102026-2`. A read-only export of that document was visually inspected:
one populated page, expiry **04 octobre 2027**, matching code, no visible
placeholders/clipping. This is pre-change evidence; Gmail's success is not an
independent inbox-delivery check. Customer content stays outside git.

`apps/backend/tests/presentation/giftCard.test.ts` exercises the actual local
HTTP app, name decoder, command validation, repository effects and selected
verified mappings. Postgres/session persistence, Google output and email
delivery are local boundaries. The PDF fixture is synthetic; the local mapper
handles simple field substitutions and uses the historically observed IPN
value, rather than running Make's expression engine. These tests establish
backend/field compatibility, not a new Make execution or production PDF render.

**Pending operational work:** complete and privately verify the paired protected
Make keychain/backend env and redirect setting **before merging into `main`**;
then automatic enforcing image deployment and an explicitly approved controlled
live run. Historical and local evidence do not satisfy the pre-merge gate.
