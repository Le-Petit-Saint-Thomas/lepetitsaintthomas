# Infrastructure

Everything that runs Le Petit Saint Thomas, in one package.

## What runs where

| What | Where | Defined in |
| --- | --- | --- |
| The four applications (API, restaurant, backoffice, housing) and PostgreSQL | One Hetzner server (`lpst-prod`, CPX22, Nuremberg, in the Hetzner project "Default"), as containers under `/opt/lpst` | [`deploy/hetzner/compose.yaml`](deploy/hetzner/compose.yaml) |
| Routing, redirects and certificates on that server | Caddy, on the server | [`deploy/hetzner/Caddyfile`](deploy/hetzner/Caddyfile) |
| The server itself, its IPv4, firewall and SSH keys | Hetzner Cloud | [`src/hetzner.ts`](src/hetzner.ts) |
| Menu PDFs and encrypted database backups | Two private Cloudflare R2 buckets (EU) | [`src/cloudflare.ts`](src/cloudflare.ts) |
| DNS, the tunnel to the server, TLS settings, rate limiting, Access on the backoffice | Cloudflare, once enabled (DNS is at OVH until then) | [`src/edge.ts`](src/edge.ts) |
| Uptime monitoring | A second, small Hetzner server running Uptime Kuma | [`src/monitoring*.ts`](src), [`deploy/monitoring`](deploy/monitoring) |
| The applications' images | Docker Hub (`lepetitsaintthomas/*`), built by CI | [`docker/`](docker) |
| Sending mail | The restaurant's Google Workspace, over SMTP | the server's environment |

Secrets live in two places only: the server's `/opt/lpst/env/*.env` files (examples in [`deploy/hetzner/env`](deploy/hetzner/env)) and GitHub's environments (the SSH access CI deploys with). Pulumi's state is the operator's, encrypted with a passphrase.

## Layout

| Folder | What it holds |
| --- | --- |
| `index.ts`, `src/` | The Pulumi program (TypeScript): Hetzner, Cloudflare, monitoring |
| `docker/` | The production Dockerfiles (`server.Dockerfile`, `web.Dockerfile` for the three sites) and the development services (`compose.dev.yaml`) |
| `deploy/hetzner/` | What is installed on the server: compose file, Caddy, the rollout, backup and restore scripts. [Its README](deploy/hetzner/README.md) is the contract |
| `deploy/monitoring/` | The monitoring server's stack and scripts. [Its README](deploy/monitoring/README.md) |

## Commands

```sh
bun nx run lpst-infra:typecheck
bun nx run lpst-infra:test            # Pulumi on offline mocks, then the Linux fixtures (Docker)
bun nx run lpst-infra:test:workflows  # the workflows' contracts
bun nx run lpst-infra:preview         # pulumi preview, with the operator's stack
bun nx run lpst-infra:apply           # pulumi up
```

`preview` and `apply` need the Pulumi CLI at the version in [`Pulumi.yaml`](Pulumi.yaml) and four values from the vault: `PULUMI_BACKEND_URL` and `PULUMI_CONFIG_PASSPHRASE` (item `Pulumi · production`), `CLOUDFLARE_API_TOKEN` with the S3 credentials derived from it, which reach the state bucket (item `Cloudflare API token (Pulumi) · production`), and `HCLOUD_TOKEN`. The state of the `prod` stack lives in the private R2 bucket `lpst-pulumi-state`, not on anyone's computer. The stack's settings (`Pulumi.prod.yaml`, ignored by git, no secret in it) are kept in the vault too; [`Pulumi.prod.yaml.example`](Pulumi.prod.yaml.example) lists every setting.

The Cloudflare token is scoped to this account and these zones, with only: Zone (edit), DNS (edit), Zone Settings (edit), Zone WAF (edit), Cloudflare Tunnel (edit), Access: Apps and Policies (edit), Workers R2 Storage (edit). Nothing account-wide beyond those.

## Protected resources

The server, its IPv4, the firewall, the SSH keys, both buckets, the zones and the tunnel are `protect`ed: Pulumi refuses to delete them. Two providers are pinned and updated by hand, because an upgrade changes how adopted resources behave: `@pulumi/hcloud` (an imported server's network must not be re-planned: verify the server's IP assignment through Hetzner's API before and after any apply) and `@pulumi/command` (the monitoring runtime's triggers).

## Releases

CI releases the applications ([the root README](../../README.md#ci-and-releases)): it builds an image from `docker/`, pushes it, and calls the server's `/opt/lpst/scripts/deploy-service.sh <service> <image@digest>`, which backs the database up before an API rollout, swaps the container, checks it, and restores the previous image if it is not healthy. Never use `docker compose down` for a rollout.

## Operations

Secrets and accounts are in the `LPST` vault in Proton Pass (`Production` and `Accounts`).

### Getting onto the server

`ssh deploy@188.245.18.89`, with a key in `~deploy/.ssh/authorized_keys`. Hetzner only installs a project's keys when a server is created: to authorize a new key on the running server, add it from a session that already has access. The host key's fingerprints are in the vault (`Server · lpst-prod`); check them before trusting a first connection.

### Rolling back a release

Each release's log names the image digest it deployed, and the server keeps the previous one (`/opt/lpst/state/image-retention-<service>.env`):

```sh
/opt/lpst/scripts/deploy-service.sh backend lepetitsaintthomas/backend@sha256:<previous digest>
```

The services are `backend`, `restaurant`, `admin` and `housing`. The API's migrations are additive, so the previous image runs on the migrated database. The Express server that preceded the rebuild ignores the `auth` schema and still reads `SESSION_KEY`; roll the backoffice back with it, since the two sign in differently.

### Database backups and restore

`lpst-db-backup.timer` dumps the database every hour, encrypts it with age to `AGE_BACKUP_RECIPIENT` (`/opt/lpst/env/backup.env`) and uploads it to the `lpst-db-backups` bucket, where it is kept 30 days. The server holds only the public key: the private one is in the vault (`Database backups age identity · production`) and nowhere else. Backups made before 2026-11-24 18:34 UTC used an earlier key that was lost and cannot be read.

To read one: download it from the bucket, then `age --decrypt --identity <file holding the identity> backup.dump.age | pg_restore --list`. A restore goes into a new, separate database first (`scripts/restore-db.sh`, described in [`deploy/hetzner/README.md`](deploy/hetzner/README.md)), never over the live one.

### Gift cards and Make

The Make scenario "Le Petit Saint Thomas - PayPal Gift Card" calls `POST https://api.lepetitsaintthomas.com/gift-card` after each PayPal payment, with `Authorization: Bearer <key>` from a protected API-key keychain (redirects off, "stop on HTTP error" on), and uses the `giftId` of the 201 answer in the voucher, the spreadsheet row and the email.

- The key is `GIFT_CARD_API_KEY` in `/opt/lpst/env/backend.env`: 32 random bytes as 64 lowercase hex characters, the same value in Make's keychain. Changing it means changing both, Make first.
- 401 means the two disagree; 503 means the server's key is missing or malformed; 400 means the body was refused.
- Issuing is not idempotent: never replay a customer's run to test. An anonymous POST must answer 401, and an authorized `{}` must answer 400: those two checks create nothing.

### Turnstile on the public forms

The edge creates one invisible Turnstile widget (visitors never see it) for `lepetitsaintthomas.com` and `leclosdupetitsaintthomas.com` (`src/edge.ts`). Its two keys are in `pulumi stack output edge --show-secrets`, and nothing is checked until both are installed, the sites first:

1. **`turnstileSiteKey`** (public) goes into the sites' builds: `NEXT_PUBLIC_TURNSTILE_SITE_KEY` in `packages/lpst-restaurant/.env.production`, and the default of the `NEXT_PUBLIC_TURNSTILE_SITE_KEY` build argument in `docker/web.Dockerfile` for the housing site. Commit both and let the release ship the sites: their forms then send a token.
2. **`turnstileSecretKey`** (secret) goes into `/opt/lpst/env/backend.env` as `TURNSTILE_SECRET_KEY`, then the API is restarted on its current image (`/opt/lpst/scripts/deploy-service.sh backend <current image@digest>`). From then on, `POST /booking`, `/contact` and `/newsletterSubscription` answer 403 without a valid token. If Cloudflare's verification cannot be reached, submissions go through and the API logs `Turnstile could not verify a submission`.

Emptying `TURNSTILE_SECRET_KEY` and restarting the API turns the check off again.

### Monitoring

`production-health.yml` checks the four public addresses and the server's health every six hours. On the server, `lpst-monitoring-health.timer` runs `check-host.sh` every minute and pushes the result to Uptime Kuma at `monitoring.lepetitsaintthomas.com` (`deploy/monitoring`, enabled by `monitoring` in the Pulumi stack; [its README](deploy/monitoring/README.md) covers the stack and its scripts). Kuma's owner signs in with a password and MFA: a runtime update needs a fresh `monitoringAdminTotp`, and its ownership is never reset to get around that.

### Moving DNS and the edge to Cloudflare

Today DNS is at OVH and Caddy answers on the server's public ports. `src/edge.ts` puts Cloudflare in front: the three zones, proxied records, a tunnel to Caddy, strict TLS, DNSSEC, a rate limit on the public forms and Access in front of the backoffice. Nothing exists until the stack sets `edge.enabled`, and nothing changes for visitors until the name servers move.

1. **List the records that are not the sites'.** Export each zone from OVH (`lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`, `restaurant-petit-st-thomas.com`) and put every record except the sites' own A/AAAA/CNAME under `edge.records` ([`Pulumi.prod.yaml.example`](Pulumi.prod.yaml.example)). Mail depends on it: MX, SPF, DKIM, DMARC, and any verification record. A record missing here stops existing at cutover.
2. **Create the edge.** Set `edge.enabled: true` with `access: false`, then `preview` (only additions), `apply`, and `pulumi stack output edge --show-secrets` for each zone's name servers and the tunnel's token. Check Cloudflare's copy of every record against OVH's (`dig @<a Cloudflare name server> ...` beside `dig @<the OVH one> ...`). A host that is a tunnel record cannot hold another record at Cloudflare: a TXT that sat beside an A record at OVH has to go or move.
3. **Start the tunnel.** Put `TUNNEL_TOKEN=<token>` in `/opt/lpst/env/tunnel.env` (mode 0600, owner `deploy`), then, under the deploy lock, `docker compose -p lpst -f compose.yaml --project-directory /opt/lpst --env-file image-refs.env --profile tunnel up --detach --no-deps tunnel`. Its log shows four registered connections. It reaches Caddy on the loopback under each public name, so Caddy's routes and certificates stay as they are. Cloudflare routes nothing for a zone that is not active yet, so the path through the edge cannot be tried before the cutover; what can be is the tunnel's side of it, from the server: `curl --resolve <host>:443:127.0.0.1 https://<host>/` for every host of `HOSTS` in `src/edge.ts`.
4. **Cut over, one zone at a time, in two steps.** List the zone in `edge.directZones` and apply: Cloudflare then answers with the server's address, unproxied, exactly as OVH does, so moving the name servers changes nothing for visitors. At the registrar, disable DNSSEC and wait a day (a zone signed by OVH and served by Cloudflare does not resolve), then set Cloudflare's name servers. Once the zone is active and Cloudflare has issued its certificate (SSL/TLS, Edge Certificates), take the zone out of `directZones` and apply: its sites now go through the tunnel. Start with `restaurant-petit-st-thomas.com` (redirects only), then the housing site, then the restaurant. `restaurant-petit-st-thomas.com` is registered at Cloudflare; the two others are registered at OVH.
5. **After.** Two days after a zone's name servers moved, add its DS record from Cloudflare at the registrar: a resolver that still asks the previous name servers would refuse a zone signed with Cloudflare's key. A domain registered at Cloudflare gets its DS record without anyone asking. Set `access: true` only if the backoffice should sit behind Cloudflare Access (it does not, by the owner's choice: its own Google and passkey sign-in guards it); Access only accepts a host of an active zone.
6. **Close the web ports.** Set `edge.closePublicWeb: true`, `preview`, `apply`: the firewall keeps SSH only. Caddy still renews its certificates: Let's Encrypt's requests for `/.well-known/acme-challenge/` come through Cloudflare and the tunnel to Caddy's plain port (`curl http://<host>/.well-known/acme-challenge/x` answers with Caddy's redirect, not Cloudflare's). The tunnel does not check Caddy's certificate on the loopback (`noTlsVerify`), so a renewal that failed would not take a site down; watch for one in `journalctl -u caddy` all the same.

Going back: before step 4, stop the tunnel and set `edge.enabled: false` (the zones and tunnel are protected and stay until unprotected by hand). After it, reopen the ports, then point the name servers back to OVH, whose zones should be kept for a month.
