# Mercurial production operations

Mercurial is an LPST service at **https://mercurial.lepetitsaintthomas.com**. The deployment contract is a standalone Node 22 Docker container on the existing shared Hetzner host, provisioned through the adopted local Pulumi stack. PostgreSQL stays on Neon; sign-in moves to managed Neon Auth, which uses Better Auth. An authenticated Cloudflare Worker runs Clef PDF screening. DNS/DNSSEC stay at OVH.

## Execution status

The 2026-10-05 repository migration prepares the new container, managed-auth adapter, Pulumi runtime/Worker resources and deployment workflows. Production still uses Vercel while authentication and the complete Docker artifact are qualified. The previous Vercel deployment remains the rollback artifact until Hetzner qualification succeeds.

On 2026-10-05, Pulumi created the protected `lpst-mercurial-invoice-screening` Worker and its production endpoint in Cloudflare account `d25599071664f759e06d5b4d57a6e15b`. The saved plan excluded the existing Kuma commands and created only those two resources; all other resources stayed unchanged. The endpoint is `https://lpst-mercurial-invoice-screening.maxime-brmd.workers.dev/screen`, with preview URLs and source logging disabled. Live checks returned health 200, invalid method 405, anonymous POST 401, authenticated invalid input 400 and query-bearing URL 404. These checks performed no inference. Updated state/configuration and the private Worker key are retained in the owner's encrypted `mercurial-20261005/worker-state-recovery.tar.age` recovery archive. Application cutover and managed-auth qualification remain pending.

Managed Auth is enabled in the separate Frankfurt project `lpst-mercurial-auth` (`frosty-mode-72245750`), production branch `br-orange-flower-b2tm5oea`, database `neondb`. Its base URL is `https://ep-blue-bar-b2hoxcib.neonauth.c-6.eu-central-1.aws.neon.tech/neondb/auth`. The existing Google client is configured there, and its Neon callback was saved with owner approval on 2026-10-06; both original callbacks remain registered. Password sign-in is explicitly disabled. Direct OTP probes do not yet establish that OTP is disabled for an existing user, so Google-only activation remains pending.

The original runtime configuration was recovered privately and archived with age encryption. Its Gmail encryption key successfully decrypted both retained token values. All eight live migration checksums match the committed SQL, and a read-only issuer preflight found zero local `neon-auth` account bindings. No production business rows were changed. Full runtime environment and SSH-key secrets have been encrypted in the adopted Pulumi configuration and their complete contents verified by a private round trip; runtime installation and DNS cutover remain pending.

## Retained resources and data

- Neon business project `restless-bread-12145487`, Frankfurt, PostgreSQL 18; default branch `production` (`br-misty-wind-b100tfdf`), no expiration. Retain its database, private originals, local users, establishment memberships and Gmail connections.
- The Auth project is separate from that business database. The original project's existing empty `neon_auth` scaffold and internal roles prevented managed activation; all temporary schema/privilege adjustments were reverted and independently compared with the baseline. Do not repair vendor-owned roles or replace the retained business database to enable Auth.
- Hetzner production server `168428319`, CPX22/nbg1, IPv4 `188.245.18.89`. Reuse its protected imported Pulumi resources and `/opt/lpst` contract; never create a replacement stack from the example.
- Keep all eight committed Prisma migrations unchanged. Code uses `Mercurial*` models and `/api/mercurial` routes; physical `v2_*` tables remain mapped for data compatibility. This rename does not recreate tables or reimport business data.
- The old Python/Docling `invoice-evidence` service and shadow endpoint are removed. They were custom legacy processing, and were unused by the current importer. Historical prototype documentation is retained as history only.

## Managed Neon Auth

Use the provisioned Auth project while retaining the independent business `DATABASE_URL`. Configure **Google only** and disable every other account sign-in method, including email/password, OTP, magic links, anonymous accounts and other OAuth providers. Verify the managed configuration and plugin settings before rollout: a Google account link does not prove which method created a session, and an enabled email method could authenticate an already linked user. Trust only the canonical Mercurial origin. Local development may use its separately configured localhost origin; production has no preview origins or credentials. Configure the existing Google web client in Neon Auth and retain its external Google subject identities. The Google callback is:

```text
{NEON_AUTH_BASE_URL}/callback/google
```

Neon's current API has no separate email-OTP disable switch; its guide lists enabled email sign-in as a prerequisite. Saved configuration has `email_and_password.enabled=false`, password signup disabled, email verification required, magic-link/phone/organization plugins disabled, automatic localhost trust disabled, only custom Google configured and only the canonical Mercurial origin trusted. Password routes specifically reject the disabled method; OTP send routes return success and an invalid-code sign-in returns `INVALID_OTP`. Those OTP results are insufficient qualification: use an existing synthetic identity and a valid code in an isolated Auth environment, or obtain a provider-supported disabled-method denial, before claiming Google-only sign-in. Inspect only safe configuration fields because plugin/OAuth responses can contain stored credentials. Anonymous Data API JWTs do not create Auth sessions, and Mercurial does not accept those bearer tokens. See [Neon Auth API management](https://neon.com/docs/auth/guides/manage-auth-api) and [email OTP prerequisites](https://neon.com/docs/auth/guides/plugins/email-otp).

Neon supplies `NEON_AUTH_BASE_URL` including its `/auth` path. Set a private random `NEON_AUTH_COOKIE_SECRET` of at least 32 characters and `AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com`. The app validates fresh managed sessions, verified email/domain and an exclusive Google account. Managed issuer+subject bindings map to existing local users only when their verified email and recorded Google account ID agree. New managed identities never replace existing memberships or Gmail state. Legacy Better Auth browser sessions require Google sign-in again; do not reset local users, delete legacy tables or replace the Gmail encryption key.

Google sign-in configuration belongs to Neon. The app's `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` remain for **separate Gmail read-only consent**. Register that unchanged callback:

```text
https://mercurial.lepetitsaintthomas.com/api/mailboxes/google/callback
```

Use `MERCURIAL_URL=https://mercurial.lepetitsaintthomas.com` so Gmail redirects cannot inherit an upstream Auth origin or request Host. Preserve `GMAIL_TOKEN_ENCRYPTION_KEY`, R2 credentials, original locators, extraction provider/model/effort and the verified buyer configuration. Never print runtime secrets or commit environment files.

## Pulumi and runtime installation

Use the existing passphrase-encrypted local `prod` state and provider credentials; leave `PULUMI_STACK` unset. The [stack example](../../infra/Pulumi.prod.yaml.example) describes two optional settings:

- `mercurialScreening` enables the protected `lpst-mercurial-invoice-screening` Worker and its production `workers.dev` endpoint. Provide the account's **existing** Workers subdomain and the separate secret `mercurialClefKey`. Pulumi never creates/replaces the account subdomain; previews and source logging are disabled.
- `mercurialRuntime` enables the protected retained SSH Command on the existing Hetzner host. Supply its independently verified pinned host key, a reconciliation generation, secret `mercurialRuntimeSshPrivateKey`, and full literal secret `mercurialRuntimeEnv`. It installs `/opt/lpst/env/mercurial.env` through secret stdin under the shared deploy lock.

The runtime command checks the trusted root config helper's exact reviewed SHA before making changes. Upgrade that root-owned privileged helper separately through trusted operator SSH, as specified by [Hetzner deployment](../../deploy/hetzner/README.md); staged configuration cannot replace it. Preview with `--refresh`, save an exact plan, inspect it for only the intended optional resources/command update, then apply that same plan with `--refresh`. Verify protected server/Primary IP assignments before and after. Save encrypted off-server recovery of updated state/configuration and runtime secrets.

The shared Compose profile `mercurial` binds container port 3000 only to loopback 3003 and caps memory at 2 GiB. Existing four-app image-ref state works before Mercurial is installed. First rollout requires 2 GiB plus 256 MiB available memory; subsequent rollout requires 256 MiB. Insufficient capacity fails before changing image state. Mercurial does not use the backend's local PostgreSQL or its backup/migration flow; Neon owns its database recovery.

## Build, deploy and qualify

From the repository root, use Node 22 and root-pinned pnpm:

```sh
pnpm install --frozen-lockfile
pnpm mercurial:typecheck
pnpm mercurial:verify:database
pnpm mercurial:test:screening
docker build --platform linux/amd64 -f apps/mercurial/Dockerfile -t lpst-mercurial-candidate .
```

The Docker build generates Prisma and compiles with synthetic values, then checks traced native PDF dependencies and HTTP authentication boundaries in an isolated copy of the actual standalone artifact. No production secret or migration runs during image construction. The runner uses the unprivileged `node` user; the Prisma migration CLI is excluded. Future schema changes need an explicit pre-rollout operator `prisma migrate deploy` against Neon from the frozen reviewed checkout, plus migration/recovery qualification before image rollout. Never use `db push`.

`.github/workflows/deploy-mercurial.yml` builds an amd64 image under `lepetitsaintthomas/mercurial`, waits for green CI on the exact `main` commit, and rolls out its immutable digest under the shared lock. The main-restricted `mercurial` GitHub environment needs the four `HETZNER_*` SSH secrets; registry secrets stay repository-scoped like the other apps. Manual dispatch remains a deliberate CI-gate override on `main`. Shared config must be reconciled first. No Compose `down` is used, and failed first/subsequent deployments restore the previous image refs.

Before DNS cutover, qualify the actual container through a controlled operator path: `/api/auth/ok`, anonymous business API 401, real Google sign-in retaining the same local user/memberships, existing private PDF retrieval and existing Gmail connection visibility. Temporarily set `MERCURIAL_VERIFY_RUNTIME=1` for the authenticated synthetic PDF diagnostic; it accepts no external PDF or AI request. Verify PDF native text, PNG/JPEG rendering and layout in the actual Linux runtime, then set the flag back to `0`. Synthetic checks never qualify real provider accuracy or financial admission.

## Clef screening

Set both `MERCURIAL_CLEF_URL` (the Pulumi output) and `MERCURIAL_CLEF_KEY` (the matching secret) to enable it; omit both to disable it. Explicit empty/partial values fail closed. Each PDF page is rendered as JPEG in a bounded child process. Clef receives the full document's pages and server-configured buyer identity, with at most four pages, 4 MiB per image and 8 MiB total decoded images. Larger documents stop visibly; no prefix, remote image or silent truncation is submitted. The app enforces a 15-second request budget and validates complete page membership.

The private persisted receipt contains source/image hashes and normalized document type, buyer role, readability and token usage. It neither rewrites extracted rows nor admits prices. Financial extraction and current evidence/tenant checks retain authority; classification confidence is not source proof. No new provider traffic is performed by the offline qualification suite.

## DNS, schedules and recovery

At OVH replace only the `mercurial` Vercel CNAME with an A record for `188.245.18.89`, TTL 300, after managed Google callbacks and Hetzner qualification pass. Preserve other web/mail/NS/DS records. Check Caddy certificate issuance and strict public HTTPS. The deploy workflow verifies `/api/auth/ok`=200 and anonymous `/api/mercurial/inventories`=401. Enable the scheduled production health check only once the Mercurial runtime is installed.

Daily Gmail sync lives in `.github/workflows/mercurial-mailboxes.yml` at 03:00 UTC. Provision `MERCURIAL_CRON_SECRET` in the `mercurial` environment with the same value as runtime `GMAIL_CRON_SECRET`; set repository variable `MERCURIAL_CRON_ENABLED=true` only after cutover and provider access qualification. Both manual and scheduled runs are gated; disabling the variable stops future collection/draining. Gmail callbacks, manual sync, uploads and retries can also dispatch extraction, so account for them during any controlled provider test.

For an app rollback, use the previous immutable digest and retain the same Neon data and managed-auth bindings. For initial hosting rollback, restore the recorded Vercel CNAME and previous Vercel artifact with its original auth setup; existing business data and Gmail remain intact. Do not reset Neon to a stale branch or remove current originals. Retire Vercel deploy/cron credentials and artifacts only after the successful Hetzner cutover is recorded and the recovery path is accepted.
