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

`preview` and `apply` need the Pulumi CLI at the version in [`Pulumi.yaml`](Pulumi.yaml), the stack's passphrase, and `HCLOUD_TOKEN` and `CLOUDFLARE_API_TOKEN`. [`Pulumi.prod.yaml.example`](Pulumi.prod.yaml.example) lists every setting.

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

### Monitoring

`production-health.yml` checks the four public addresses and the server's health every six hours. On the server, `lpst-monitoring-health.timer` runs `check-host.sh` every minute and pushes the result to Uptime Kuma at `monitoring.lepetitsaintthomas.com` (`deploy/monitoring`, enabled by `monitoring` in the Pulumi stack; [its README](deploy/monitoring/README.md) covers the stack and its scripts). Kuma's owner signs in with a password and MFA: a runtime update needs a fresh `monitoringAdminTotp`, and its ownership is never reset to get around that.

### Moving DNS and the edge to Cloudflare

Today DNS is at OVH and Caddy answers on the server's public ports. `src/edge.ts` puts Cloudflare in front: the three zones, proxied records, a tunnel to Caddy, strict TLS, DNSSEC, a rate limit on the public forms and Access in front of the backoffice. Nothing exists until the stack sets `edge.enabled`, and nothing changes for visitors until the name servers move.

1. **List the records that are not the sites'.** Export each zone from OVH (`lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`, `restaurant-petit-st-thomas.com`) and put every record except the sites' own A/AAAA/CNAME under `edge.records` ([`Pulumi.prod.yaml.example`](Pulumi.prod.yaml.example)). Mail depends on it: MX, SPF, DKIM, DMARC, and any verification record. A record missing here stops existing at cutover.
2. **Create the edge.** `preview` (only additions), `apply`, then `pulumi stack output edge --show-secrets` for each zone's name servers and the tunnel's token. Compare the zones at Cloudflare with the exports once more.
3. **Start the tunnel.** Put `TUNNEL_TOKEN=<token>` in `/opt/lpst/env/tunnel.env` (mode 0600, owner `deploy`), then `cd /opt/lpst && docker compose --profile tunnel up --detach tunnel`. It reaches Caddy on the loopback under each public name, so Caddy's routes and certificates stay as they are. Test every host of `HOSTS` in `src/edge.ts` through Cloudflare before any DNS change (`curl --resolve <host>:443:<a Cloudflare address of the zone> https://<host>/`), plus the backoffice's Access login, a menu PDF and a reservation.
4. **Cut over.** At the registrar, disable DNSSEC and wait a day (a zone signed by OVH and served by Cloudflare does not resolve), then set Cloudflare's name servers. Start with `restaurant-petit-st-thomas.com` (redirects only), then the housing site, then the restaurant.
5. **After.** Add each zone's DS record from Cloudflare at the registrar. Watch one certificate renewal in Caddy's log (`journalctl -u caddy`): the tunnel sends `/.well-known/acme-challenge/` to Caddy's plain port for it.
6. **Close the web ports.** Only after a renewal has worked through the tunnel: set `edge.closePublicWeb: true`, `preview`, `apply`. The firewall keeps SSH only.

Going back: before step 4, stop the tunnel and set `edge.enabled: false` (the zones and tunnel are protected and stay until unprotected by hand). After it, reopen the ports, then point the name servers back to OVH, whose zones should be kept for a month.
