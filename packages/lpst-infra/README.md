# Infrastructure

Everything that runs Le Petit Saint Thomas, in one package.

## What runs where

| What | Where | Defined in |
| --- | --- | --- |
| The API (`backend`) and PostgreSQL | One Hetzner server (`lpst-prod`, CPX22, Nuremberg, in the Hetzner project "Default"), as containers under `/opt/lpst` | [`deploy/hetzner/compose.yaml`](deploy/hetzner/compose.yaml) |
| The three web applications (`lpst-restaurant`, `lpst-housing`, `lpst-admin`) | Cloudflare Workers via Alchemy (`@alchemy.run/cloudflare`) | [`src/workers.stack.ts`](src/workers.stack.ts) |
| Routing, redirects and certificates on that server | Caddy, on the server | [`deploy/hetzner/Caddyfile`](deploy/hetzner/Caddyfile) |
| The server itself, its IPv4, firewall and SSH keys | Hetzner Cloud | [`src/hetzner.ts`](src/hetzner.ts) |
| Menu PDFs and encrypted database backups | Two private Cloudflare R2 buckets (EU) | [`src/cloudflare.ts`](src/cloudflare.ts) |
| DNS, the tunnel to the server, TLS settings, rate limiting, Access on the backoffice | Cloudflare, once enabled (DNS is at OVH until then) | [`src/edge.ts`](src/edge.ts) |
| Uptime monitoring | A second, small Hetzner server running Uptime Kuma | [`src/monitoring*.ts`](src), [`deploy/monitoring`](deploy/monitoring) |
| The backend API image | Docker Hub (`lepetitsaintthomas/backend`), built by CI | [`docker/server.Dockerfile`](docker/server.Dockerfile) |
| Sending mail | The restaurant's Google Workspace, over SMTP | the server's environment |

Secrets live in two places only: the server's `/opt/lpst/env/*.env` files (examples in [`deploy/hetzner/env`](deploy/hetzner/env)) and GitHub's environments (the SSH access and Cloudflare Workers tokens CI deploys with). Pulumi's state is the operator's, encrypted with a passphrase.

## Layout

| Folder | What it holds |
| --- | --- |
| `index.ts`, `src/` | The Pulumi program (Hetzner, Cloudflare edge/R2, monitoring) and Alchemy Cloudflare Workers stacks (`src/*.stack.ts`) |
| `docker/` | The production backend Dockerfile (`server.Dockerfile`) and the development services (`compose.dev.yaml`) |
| `deploy/hetzner/` | What is installed on the server: compose file, Caddy, the rollout, backup and restore scripts. [Its README](deploy/hetzner/README.md) is the contract |
| `deploy/monitoring/` | The monitoring server's stack and scripts. [Its README](deploy/monitoring/README.md) |

## Commands

```sh
bun nx run lpst-infra:typecheck
bun nx run lpst-infra:test                        # Pulumi & Alchemy unit tests, then the Linux fixtures (Docker)
bun nx run lpst-infra:test:workflows              # the workflows' contracts
bun nx run lpst-infra:preview                     # pulumi preview, with the operator's stack
bun nx run lpst-infra:apply                       # pulumi up
bun nx run lpst-infra:workers:plan                # Alchemy plan for all three Cloudflare Workers
bun nx run lpst-infra:workers:deploy              # Alchemy deploy for all three Cloudflare Workers
bun nx run lpst-infra:workers:plan:restaurant     # Alchemy plan for lpst-restaurant (also :housing, :admin)
bun nx run lpst-infra:workers:deploy:restaurant   # Alchemy deploy for lpst-restaurant (also :housing, :admin)
```

`preview` and `apply` need the Pulumi CLI at the version in [`Pulumi.yaml`](Pulumi.yaml) and four values from the operator's secrets vault: `PULUMI_BACKEND_URL` and `PULUMI_CONFIG_PASSPHRASE`, `CLOUDFLARE_API_TOKEN` with the S3 credentials derived from it, which reach the state bucket, and `HCLOUD_TOKEN`. The state of the `prod` stack lives in the private R2 bucket `lpst-pulumi-state`, not on anyone's computer. The stack's settings (`Pulumi.prod.yaml`, ignored by git, no secret in it) are kept in the vault too; [`Pulumi.prod.yaml.example`](Pulumi.prod.yaml.example) lists every setting.

The Cloudflare tokens are scoped to this account and the three zones only:

- **Pulumi token** (`CLOUDFLARE_API_TOKEN` for `preview`/`apply` and the `infrastructure` GitHub environment): `Zone: Edit`, `DNS: Edit`, `Zone Settings: Edit`, `Zone WAF: Edit`, `Cloudflare Tunnel: Edit`, `Access: Apps and Policies: Edit`, `Workers R2 Storage: Edit`. Nothing account-wide beyond those.
- **Alchemy Workers token** (`CLOUDFLARE_API_TOKEN` in the `website-restaurant`, `website-admin`, and `website-housing` GitHub environments, alongside `CLOUDFLARE_ACCOUNT_ID`): required by `Cloudflare.state()`, `workers:plan`/`workers:deploy`, and `src/worker-rollback.ts`:
  - `Account > Workers Scripts: Edit` (deploying Workers, version snapshots, and rollback promotions)
  - `Account > Secrets Store: Edit` (Alchemy `Cloudflare.state()` and Worker secret bindings)
  - `Zone > Workers Routes: Edit` (attaching Worker Custom Domains)
  - `Zone > Zone: Read` (resolving zone IDs for custom domains)
  - `Zone > DNS: Edit` (managing Worker Custom Domain DNS records)
  - **Account prerequisite**: the Cloudflare account's `workers.dev` subdomain must be enabled so `Cloudflare.state()` can bootstrap and reach `alchemy-state-store` (`--yes` creates it automatically on first deploy; the three production app Workers themselves disable `*.workers.dev` via `workersDev: false`). Set `PROXY_TRUST_SECRET` identically on `website-restaurant`, `website-housing`, and Hetzner `/opt/lpst/env/backend.env`, and leave `WORKER_CPU_MS` / `WORKER_SUBREQUESTS` unset on the Cloudflare Free plan.

## Protected resources

The server, its IPv4, the firewall, the SSH keys, both buckets, the zones and the tunnel are `protect`ed: Pulumi refuses to delete them. Two providers are pinned and updated by hand, because an upgrade changes how adopted resources behave: `@pulumi/hcloud` (an imported server's network must not be re-planned: verify the server's IP assignment through Hetzner's API before and after any apply) and `@pulumi/command` (the monitoring runtime's triggers).

## Releases

CI releases the applications ([the root README](../../README.md#ci-and-releases)), the API backend first:

- **`lpst-server` (`backend`)**: builds `docker/server.Dockerfile`, pushes `lepetitsaintthomas/backend`, and calls the server's `/opt/lpst/scripts/deploy-service.sh backend <image@digest>`, which backs the database up before the rollout, swaps the container, checks loopback `/health`, and restores the previous image if it is not healthy. Never use `docker compose down` for a rollout.
- **`lpst-restaurant`, `lpst-admin`, `lpst-housing`**: deployed directly to Cloudflare Workers via Alchemy (`bunx --bun alchemy deploy --yes --no-input --stage prod --config src/<app>.stack.ts`).

## Operations

Secrets and operator accounts are managed in the team's private secrets vault.

### Getting onto the server

`ssh deploy@<HETZNER_IPV4>`, with a key in `~deploy/.ssh/authorized_keys`. Hetzner only installs a project's keys when a server is created: to authorize a new key on the running server, add it from a session that already has access. The host key's fingerprints are stored in the secrets vault; check them before trusting a first connection.

### Rolling back a release

For `backend`, each release's log names the image digest it deployed, and the server keeps the previous one (`/opt/lpst/state/image-retention-backend.env`):

```sh
/opt/lpst/scripts/deploy-service.sh backend lepetitsaintthomas/backend@sha256:<previous digest>
```

Only `backend` deploys via Hetzner Docker. The API's migrations are additive, so the previous image runs on the migrated database. The Express server that preceded the rebuild ignores the `auth` schema and still reads `SESSION_KEY`. For the three web applications (`lpst-restaurant`, `lpst-admin`, `lpst-housing`), roll back by redeploying a previous commit via Alchemy (`workers:deploy:<app>`) or restoring a previous Worker version in Cloudflare.

### Database backups and restore

`lpst-db-backup.timer` dumps the database every hour, encrypts it with age to `AGE_BACKUP_RECIPIENT` (`/opt/lpst/env/backup.env`) and uploads it to the `lpst-db-backups` bucket, where it is kept 30 days. The server holds only the public key: the private one is stored in the secrets vault and nowhere else. Backups made before 2026-11-24 18:34 UTC used an earlier key that was lost and cannot be read.

To read one: download it from the bucket, then `age --decrypt --identity <file holding the identity> backup.dump.age | pg_restore --list`. A restore goes into a new, separate database first (`scripts/restore-db.sh`, described in [`deploy/hetzner/README.md`](deploy/hetzner/README.md)), never over the live one.

### Gift cards and Make

The Make scenario "Le Petit Saint Thomas - PayPal Gift Card" calls `POST https://api.lepetitsaintthomas.com/gift-card` after each PayPal payment, with `Authorization: Bearer <key>` from a protected API-key keychain (redirects off, "stop on HTTP error" on), and uses the `giftId` of the 201 answer in the voucher, the spreadsheet row and the email.

- The key is `GIFT_CARD_API_KEY` in `/opt/lpst/env/backend.env`: 32 random bytes as 64 lowercase hex characters, the same value in Make's keychain. Changing it means changing both, Make first.
- 401 means the two disagree; 503 means the server's key is missing or malformed; 400 means the body was refused.
- Issuing is not idempotent: never replay a customer's run to test. An anonymous POST must answer 401, and an authorized `{}` must answer 400: those two checks create nothing.

### Turnstile on the public forms

The edge creates one invisible Turnstile widget (visitors never see it) for `lepetitsaintthomas.com` and `leclosdupetitsaintthomas.com` (`src/edge.ts`). Its two keys are in `pulumi stack output edge --show-secrets`, and nothing is checked until both are installed, the sites first:

1. **`turnstileSiteKey`** (public) goes into the sites' Cloudflare Worker config (`PUBLIC_TURNSTILE_SITE_KEY` GitHub Actions variable consumed by `src/workers.stack.ts`, and `.env.production` defaults in `packages/lpst-restaurant` and `packages/lpst-housing`). Once deployed, the public forms send a Turnstile token.
2. **`turnstileSecretKey`** (secret) goes into `/opt/lpst/env/backend.env` as `TURNSTILE_SECRET_KEY`, then the API is restarted on its current image (`/opt/lpst/scripts/deploy-service.sh backend <current image@digest>`). From then on, `POST /booking`, `/contact` and `/newsletterSubscription` answer 403 without a valid token. If Cloudflare's verification cannot be reached, submissions go through and the API logs `Turnstile could not verify a submission`.

Emptying `TURNSTILE_SECRET_KEY` and restarting the API turns the check off again.

### Monitoring

`production-health.yml` checks the four public addresses and the server's health every six hours. On the server, `lpst-monitoring-health.timer` runs `check-host.sh` every minute and pushes the result to Uptime Kuma at `monitoring.lepetitsaintthomas.com` (`deploy/monitoring`, enabled by `monitoring` in the Pulumi stack; [its README](deploy/monitoring/README.md) covers the stack and its scripts). Kuma's owner signs in with a password and MFA: a runtime update needs a fresh `monitoringAdminTotp`, and its ownership is never reset to get around that.

### Moving DNS and the edge to Cloudflare

Today DNS is at OVH and Caddy answers on the server's public ports. `src/edge.ts` puts Cloudflare in front: the three zones, proxied records, a tunnel to Caddy, strict TLS, DNSSEC, a rate limit on the public forms and Access in front of the backoffice. Nothing exists until the stack sets `edge.enabled`, and nothing changes for visitors until the name servers move.

1. **List the records that are not the sites'.** Export each zone from OVH (`lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`, `restaurant-petit-st-thomas.com`) and put every record except the sites' own A/AAAA/CNAME under `edge.records` ([`Pulumi.prod.yaml.example`](Pulumi.prod.yaml.example)). Mail depends on it: MX, SPF, DKIM, DMARC, and any verification record. A record missing here stops existing at cutover.
2. **Create the edge.** Set `edge.enabled: true` with `access: false`, then `preview` (only additions), `apply`, and `pulumi stack output edge --show-secrets` for each zone's name servers and the tunnel's token. Check Cloudflare's copy of every record against OVH's (`dig @<a Cloudflare name server> ...` beside `dig @<the OVH one> ...`). A host that is a tunnel record cannot hold another record at Cloudflare: a TXT that sat beside an A record at OVH has to go or move.
3. **Start the tunnel.** Put `TUNNEL_TOKEN=<token>` in `/opt/lpst/env/tunnel.env` (mode 0600, owner `deploy`), then, under the deploy lock, `docker compose -p lpst -f compose.yaml --project-directory /opt/lpst --env-file image-refs.env --profile tunnel up --detach --no-deps tunnel`. Its log shows four registered connections. It reaches Caddy on the loopback under each public name, so Caddy's routes and certificates stay as they are. Cloudflare routes nothing for a zone that is not active yet, so the path through the edge cannot be tried before the cutover; what can be is the tunnel's side of it, from the server: `curl --resolve <host>:443:127.0.0.1 https://<host>/` for every host of `HOSTS` in `src/edge.ts`.
4. **Cut over, one zone at a time, coordinating `HOSTS` (`edge.directZones`) and `WORKER_CUSTOM_DOMAINS` (Alchemy).** `edge.directZones` only controls the Hetzner origin/redirect `HOSTS` in `src/edge.ts` (`www.lepetitsaintthomas.com`, `api.lepetitsaintthomas.com`, `assets.lepetitsaintthomas.com`, `www.leclosdupetitsaintthomas.com`, `restaurant-petit-st-thomas.com`, `www.restaurant-petit-st-thomas.com`): listing a zone in `directZones` makes Cloudflare answer with Hetzner's IPv4 (unproxied `A`) for those `HOSTS` instead of Tunnel `CNAME`s. The three web app domains (`WORKER_CUSTOM_DOMAINS`: `lepetitsaintthomas.com`, `admin.lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`) are **not** in `HOSTS` and are owned exclusively by Alchemy Worker Custom Domains (`src/workers.stack.ts`), so moving name servers for `lepetitsaintthomas.com` or `leclosdupetitsaintthomas.com` without Worker Custom Domains attached (or temporary records) would return `NXDOMAIN` for those three hosts. At the registrar, disable DNSSEC and wait a day (a zone signed by OVH and served by Cloudflare does not resolve), then set Cloudflare's name servers. As soon as each zone becomes active and Cloudflare issues its edge certificate, deploy its Alchemy Worker(s) (`workers:deploy:<app>`) to attach `WORKER_CUSTOM_DOMAINS`, then take the zone out of `directZones` and apply so `HOSTS` switch to the Cloudflare Tunnel. Start with `restaurant-petit-st-thomas.com` (redirects only, all in `HOSTS`), then `leclosdupetitsaintthomas.com`, then `lepetitsaintthomas.com`. `restaurant-petit-st-thomas.com` is registered at Cloudflare; the two others are registered at OVH.
5. **After.** Two days after a zone's name servers moved, add its DS record from Cloudflare at the registrar: a resolver that still asks the previous name servers would refuse a zone signed with Cloudflare's key. A domain registered at Cloudflare gets its DS record without anyone asking. Set `access: true` only if the backoffice should sit behind Cloudflare Access (it does not, by the owner's choice: its own Google and passkey sign-in guards it); Access only accepts a host of an active zone.
6. **Close the web ports.** Set `edge.closePublicWeb: true`, `preview`, `apply`: the firewall keeps SSH only. Caddy still renews its certificates: Let's Encrypt's requests for `/.well-known/acme-challenge/` come through Cloudflare and the tunnel to Caddy's plain port (`curl http://<host>/.well-known/acme-challenge/x` answers with Caddy's redirect, not Cloudflare's). The tunnel does not check Caddy's certificate on the loopback (`noTlsVerify`), so a renewal that failed would not take a site down; watch for one in `journalctl -u caddy` all the same.

Going back: before step 4, stop the tunnel and set `edge.enabled: false` (the zones and tunnel are protected and stay until unprotected by hand). After it, reopen the ports, then point the name servers back to OVH, whose zones should be kept for a month.

### Pre-merge and first-cutover runbook (Workers migration)

Both `infra.yml` and `deploy-hetzner-config.yml` wait for `ci.yml` (`wait-for-ci`), whereas `ci.yml` `release` runs `alchemy deploy --stage prod` and immediately verifies public `https://<domain>/` and `/api/health` on all three Worker custom domains. Meanwhile, Hetzner's new `apply-config.sh` and `deploy-service.sh` strictly accept only `BACKEND_IMAGE` in `/opt/lpst/image-refs.env` (failing with `Unknown image state key` on legacy `RESTAURANT_IMAGE`, `ADMIN_IMAGE`, or `HOUSING_IMAGE` lines), while the previously installed `/usr/local/sbin/lpst-apply-config` on the server is never self-updated by `deploy-hetzner-config.yml`. Sequence the first cutover to `main` in this exact order:

1. **Secrets and Cloudflare account prerequisites (before merging).**
   - In GitHub environments `website-restaurant`, `website-admin`, and `website-housing`: configure `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` with the Alchemy permissions listed above; configure identical `PROXY_TRUST_SECRET` on `website-restaurant`, `website-housing`, and Hetzner `/opt/lpst/env/backend.env` (`deploy:deploy`, mode `0600`); leave `WORKER_CPU_MS` / `WORKER_SUBREQUESTS` unset on the Cloudflare Free plan.
   - Verify the Cloudflare account's `workers.dev` subdomain is enabled so `Cloudflare.state()` can bootstrap `alchemy-state-store`.
2. **Active Cloudflare zones and Pulumi DNS cleanup before Alchemy.**
   - Ensure `lepetitsaintthomas.com` and `leclosdupetitsaintthomas.com` are active on Cloudflare before letting `ci.yml` verify public Worker URLs.
   - If Pulumi previously managed `A` or Tunnel `CNAME` records for `lepetitsaintthomas.com`, `admin.lepetitsaintthomas.com`, or `leclosdupetitsaintthomas.com`, run `bun nx run lpst-infra:apply` **before** running `alchemy deploy` so Pulumi removes those legacy records first and avoids Cloudflare Error `100116` (hostname collision) when Alchemy attaches Worker Custom Domains.
3. **Attach the three Workers via Alchemy.**
   - Deploy `workers:deploy:restaurant`, `workers:deploy:admin`, and `workers:deploy:housing` (or merge to `main` once step 2 is complete) and verify `https://<domain>/` and `https://<domain>/api/health` on all three `WORKER_CUSTOM_DOMAINS`.
4. **Lockstep Hetzner update: `/usr/local/sbin/lpst-apply-config` + `/opt/lpst/image-refs.env`.**
   - Do **not** prune `/opt/lpst/image-refs.env` while the old `/usr/local/sbin/lpst-apply-config` is installed (the old helper rejects a single-key file), and do **not** let `deploy-hetzner-config.yml` run before updating both (installing the new `deploy-service.sh` while legacy keys remain in `image-refs.env` breaks the next `backend` rollout with `Unknown image state key`, and installs the new `Caddyfile` without the three web vhosts).
   - On Hetzner as `root` under `/opt/lpst/deploy.lock` (`flock -x /opt/lpst/deploy.lock`):
     1. Install the reviewed `packages/lpst-infra/deploy/hetzner/scripts/apply-config.sh` as `/usr/local/sbin/lpst-apply-config` (`root:root`, mode `0755`).
     2. Prune `/opt/lpst/image-refs.env` (preserving `deploy:deploy`, mode `0600`) down to the single `BACKEND_IMAGE=lepetitsaintthomas/backend@sha256:...` line.
     3. Run `deploy-hetzner-config.yml` (or `sudo /usr/local/sbin/lpst-apply-config <stage>`) to install the backend-only `compose.yaml`, `Caddyfile`, and scripts.
     4. Once all three Cloudflare Workers serve live traffic, stop and remove the retired `restaurant`, `admin`, and `housing` Docker containers individually (never `docker compose down`). See [`deploy/hetzner/README.md`](deploy/hetzner/README.md#upgrading-from-the-legacy-4-service-hetzner-layout) for host-side details.
