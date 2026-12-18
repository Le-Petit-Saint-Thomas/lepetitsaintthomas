# Infrastructure

Everything that runs Le Petit Saint Thomas — 100% on Cloudflare (Workers, D1, R2, Zones, WAF, Turnstile, Access).

## What runs where

| What | Where | Defined in |
| --- | --- | --- |
| The API (`lpst-server`: `api.lepetitsaintthomas.com` + `assets.lepetitsaintthomas.com`) | Cloudflare Worker (`lpst-api-prod`) via Alchemy (`LpstApi`) | [`src/api.stack.ts`](src/api.stack.ts), [`src/workers.stack.ts`](src/workers.stack.ts) |
| The relational database (bookings, menus, announcements, gift cards, rate-limit budget, Better Auth users/passkeys) | Cloudflare D1 EU (`lpst-db-prod`, `RemovalPolicy.protect` in prod, automatic Drizzle SQL migrations) | [`src/workers.stack.ts`](src/workers.stack.ts) |
| The three web applications (`lpst-restaurant`, `lpst-housing`, `lpst-admin`) | Cloudflare Workers via Alchemy (`LpstRestaurant`, `LpstHousing`, `LpstAdmin`) | [`src/workers.stack.ts`](src/workers.stack.ts) |
| Apex/www & legacy domain `301` redirects (`www.*`, `restaurant-petit-st-thomas.com`) | Cloudflare Dynamic Redirects attached to Worker custom domains (`redirects`) | [`src/workers.stack.ts`](src/workers.stack.ts) |
| Menu PDFs | Private EU Cloudflare R2 bucket (`lpst-menus`, bound natively via `Cloudflare.R2.Bucket.lookup`) | [`src/cloudflare.ts`](src/cloudflare.ts) |
| Zones, mail DNS records (MX/SPF/DKIM/DMARC), TLS/DNSSEC/Tiered Cache, WAF/rate limits, menu PDF cache rule, Turnstile, Access | Cloudflare (Pulumi stack) | [`src/edge.ts`](src/edge.ts) |
| Outgoing email | Gmail REST API (`gmail.googleapis.com`) via `@distilled.cloud/gcp` + Google Workspace Service Account Domain-Wide Delegation | [`packages/lpst-server/src/mail/mailer.ts`](../lpst-server/src/mail/mailer.ts) |

Secrets live in GitHub environment secrets (`backend`, `website-restaurant`, `website-admin`, `website-housing`, `infrastructure`) and the team's secrets vault. Pulumi's state lives in the private R2 bucket `lpst-pulumi-state`; Alchemy's state lives in Cloudflare (`Cloudflare.state()`).

## Commands

```sh
bun nx run lpst-infra:typecheck
bun nx run lpst-infra:test                        # Pulumi mocks + Alchemy & rollback unit tests (zero Docker)
bun nx run lpst-infra:test:workflows              # workflow contract tests
bun nx run lpst-infra:preview                     # pulumi preview
bun nx run lpst-infra:apply                       # pulumi up
bun nx run lpst-infra:workers:plan                # Alchemy plan for all 4 Workers (preview stages only)
bun nx run lpst-infra:workers:deploy              # Alchemy deploy for all 4 Workers (preview stages only)
bun nx run lpst-infra:workers:plan:api            # Alchemy plan for lpst-server + D1 (also :restaurant, :housing, :admin)
bun nx run lpst-infra:workers:deploy:api          # Alchemy deploy for lpst-server + D1 (also :restaurant, :housing, :admin)
```

## Cloudflare token scopes

- **Pulumi token** (`CLOUDFLARE_API_TOKEN` in `infrastructure` environment): `Zone: Edit`, `DNS: Edit`, `Zone Settings: Edit`, `Zone WAF: Edit`, `Access: Apps and Policies: Edit`, `Workers R2 Storage: Edit`, `Account > Turnstile: Edit`, `Account > Account Analytics: Edit`.
- **Alchemy Workers token** (`CLOUDFLARE_API_TOKEN` in `backend`, `website-restaurant`, `website-admin`, and `website-housing`, alongside `CLOUDFLARE_ACCOUNT_ID`):
  - `Account > Workers Scripts: Edit` (deploying Workers, version snapshots, and atomic rollbacks)
  - `Account > D1: Edit` (`backend` environment — managing `lpst-db-prod` and applying Drizzle migrations)
  - `Account > Workers R2 Storage: Read` (`backend` environment — `Cloudflare.R2.Bucket.lookup({ name: 'lpst-menus', jurisdiction: 'eu' })`)
  - `Account > Secrets Store: Edit` (Alchemy `Cloudflare.state()` and Worker secret bindings)
  - `Zone > Workers Routes: Edit`, `Zone > Zone: Read`, `Zone > DNS: Edit`, `Zone > Dynamic Redirects: Edit` (custom domains, `assets.*` alias, and `www.*` / legacy 301 redirects)
  - **Account prerequisite**: the Cloudflare account's `workers.dev` subdomain must be enabled so `Cloudflare.state()` can bootstrap `alchemy-state-store` (the four production app Workers disable `*.workers.dev` via `workersDev: false`). Set `PROXY_TRUST_SECRET` identically across `backend`, `website-restaurant`, and `website-housing`; leave `WORKER_CPU_MS` / `WORKER_SUBREQUESTS` unset on the Cloudflare Free plan.

## Protected resources

- **Pulumi**: `lpst-menus` R2 bucket and all three Cloudflare zones (`lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`, `restaurant-petit-st-thomas.com`) have `protect: true`.
- **Alchemy**: `lpst-db-prod` (`ApiDb`) has `RemovalPolicy.protect(stage === 'prod')`, so Alchemy refuses any plan that would delete or replace the production D1 database.

## Operations

### Rolling back a Worker release

CI automatically captures the live Cloudflare Worker version ID before deploying and rolls back atomically (`?force=true`) if strict HTTPS verification fails. To roll back manually:

```sh
cd packages/lpst-infra
CLOUDFLARE_ACCOUNT_ID=<id> CLOUDFLARE_API_TOKEN=<token> \
  WORKER_NAME=lpst-api-prod ROLLBACK_VERSION_ID=<uuid> \
  bun src/worker-rollback.ts rollback
```

Valid `WORKER_NAME` values: `lpst-api-prod`, `lpst-restaurant-prod`, `lpst-admin-prod`, `lpst-housing-prod`.

### D1 backups & Time Travel recovery

Cloudflare D1 provides automatic continuous Time Travel (30-day point-in-time recovery on Paid, 7-day on Free) to any second or bookmark via `wrangler d1 time-travel info lpst-db-prod` and `wrangler d1 time-travel restore lpst-db-prod --timestamp=...`. You can also export SQL snapshots on demand with `wrangler d1 export lpst-db-prod --remote --output=backup.sql`.

### Setting up Gmail REST API (Google Workspace Service Account + Domain-Wide Delegation)

`lpst-server` sends mail over HTTPS via `@distilled.cloud/gcp/gmail_v1` using a Google Workspace Service Account impersonating a mailbox on `@lepetitsaintthomas.com` (zero SMTP sockets, full Google Workspace deliverability & limits):

1. In **Google Cloud Console**, enable the **Gmail API** (`gmail.googleapis.com`).
2. Create a Service Account (e.g. `lpst-mailer@<project>.iam.gserviceaccount.com`), generate a JSON key, and note `client_id` (numeric OAuth2 Client ID), `client_email`, `private_key`, and `private_key_id`.
3. In **Google Workspace Admin Console** → _Security_ → _Access and data control_ → _API controls_ → _Manage Domain Wide Delegation_:
   - Click **Add new**, enter the Service Account's numeric `client_id`, and grant the single narrow OAuth scope: `https://www.googleapis.com/auth/gmail.send`
4. Configure the `backend` GitHub environment:
   - Secrets: `GMAIL_SERVICE_ACCOUNT_EMAIL`, `GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY`, `GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY_ID` (optional), `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GIFT_CARD_API_KEY`, `TURNSTILE_SECRET_KEY`, `PROXY_TRUST_SECRET`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`.
   - Variables: `GMAIL_SENDER_EMAIL` (impersonated Workspace mailbox, e.g. `contact@lepetitsaintthomas.com`), `MAIL_FROM` (optional display header, e.g. `Le Petit Saint Thomas <contact@lepetitsaintthomas.com>`), `LPST_RESERVATION_EMAIL`, `LCST_CONTACT_EMAIL`.

### One-time cutover from legacy Hetzner Postgres to Cloudflare D1

1. Export existing tables (including Better Auth `user`, `account`, and `passkey` rows) from the legacy Postgres database using the `psql` command documented at the top of [`packages/lpst-server/scripts/pg-to-d1-sql.ts`](../lpst-server/scripts/pg-to-d1-sql.ts):
   ```sh
   bun packages/lpst-server/scripts/pg-to-d1-sql.ts pg-export.json > d1-import.sql
   ```
2. Provision `lpst-db-prod` + apply Drizzle baseline migrations by deploying `LpstApi` (`bun nx run lpst-infra:workers:deploy:api -- --stage prod`).
3. Import the converted SQL into `lpst-db-prod` (idempotent `INSERT OR IGNORE` + `GiftCardSequence` seeding):
   ```sh
   wrangler d1 execute lpst-db-prod --remote --file=d1-import.sql
   ```
4. Remove the legacy Hetzner Tunnel/A records from Cloudflare (by applying the updated pure-Cloudflare Pulumi stack after removing Hetzner/monitoring resources from Pulumi state or unprotecting and destroying them cleanly), then deploy `LpstApi`, `LpstRestaurant`, `LpstHousing`, and `LpstAdmin` so Alchemy attaches every custom domain, `assets.*` alias, and `www.*` / legacy redirect.
5. Verify `https://api.lepetitsaintthomas.com/health`, `https://api.lepetitsaintthomas.com/menu/public`, `https://assets.lepetitsaintthomas.com/menus/...`, admin login/passkeys, and a live test form email before deleting the retired Hetzner VPSes and Hetzner/Docker GitHub secrets (`HETZNER_*`, `HCLOUD_TOKEN`, `DOCKER_*`).

### Gift cards and Make

The Make scenario calls `POST https://api.lepetitsaintthomas.com/gift-card` with `Authorization: Bearer <GIFT_CARD_API_KEY>` (64 lowercase hex characters matching the `backend` GitHub environment secret). Issuing is not idempotent: never replay a customer's run to test.

### Turnstile on the public forms

The Pulumi edge creates one invisible Turnstile widget for `lepetitsaintthomas.com` and `leclosdupetitsaintthomas.com` (`src/edge.ts`). Configure `turnstileSiteKey` as `PUBLIC_TURNSTILE_SITE_KEY` on `website-restaurant` and `website-housing`, and `turnstileSecretKey` as `TURNSTILE_SECRET_KEY` on `backend`.
