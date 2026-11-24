# Infrastructure

Everything that runs Le Petit Saint Thomas, in one package.

## What runs where

| What | Where | Defined in |
| --- | --- | --- |
| The four applications (API, restaurant, backoffice, housing) and PostgreSQL | One Hetzner server (`lpst-prod`, CPX22, Nuremberg), as containers under `/opt/lpst` | [`deploy/hetzner/compose.yaml`](deploy/hetzner/compose.yaml) |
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
