# Mercurial production operations

Mercurial is an LPST service at **https://mercurial.lepetitsaintthomas.com**. The deployment contract is a standalone Node 22 Docker container on the existing shared Hetzner host, provisioned through the adopted local Pulumi stack. PostgreSQL stays on Neon; sign-in moves to managed Neon Auth, which uses Better Auth. An authenticated Cloudflare Worker runs Clef PDF screening. DNS/DNSSEC stay at OVH.

## Execution status

PR #49 was merged at `9874d9c9dc1824afaf79a571ceb724803a031c0c`. The qualified Mercurial image `lepetitsaintthomas/mercurial@sha256:cceab3e5020879e1b4d57352f5123f429aa9eba0f3a1c75b79d92237b319cf8d` was installed on the shared Hetzner host on 2026-10-05. A fresh 2026-10-06 check matched all eight installed runtime artifacts and the private environment, confirmed loopback auth 200/anonymous inventory 401, and found the four original services healthy at their retained digests with zero OOM kills. Managed Neon Auth and the authenticated Clef validation boundary are reachable from the running container.

Public DNS still uses the Vercel CNAME below. Mercurial's deploy workflow is paused and `MERCURIAL_CRON_ENABLED` is unset; the original Vercel daily mailbox schedule was disabled on 2026-10-06 with its definition retained. The previous Vercel deployment remains the public service and rollback artifact. Canonical HTTPS, real Google sign-in, private PDF retrieval, the authenticated native PDF diagnostic and the single Hetzner mailbox schedule remain activation gates. The runtime diagnostic flag is currently `1` for that qualification window and must return to `0` before final acceptance.

On 2026-10-06 the owner selected Google Cloud project `mercurial-510806` (number `961596795254`) in organization `lepetitsaintthomas.com` (`751760237350`) for both Google sign-in and separate Gmail authorization, and initialized its External OAuth application. The owner created the Web client with all three callbacks, downloaded its JSON and authenticated Google Application Default Credentials as the corporate administrator. The client and its project/org identity were verified privately and imported into encrypted Pulumi configuration. Reviewed refreshed plans enabled Gmail, reconciled the sole Google provider in managed Neon Auth and installed the matching Hetzner environment. Private readback verified the new client ID and Neon's masked secret suffix; the installed environment matched the expected bundle with only Google credentials changed, and the protected server/Primary IP assignment stayed unchanged. The previously qualified main image was reloaded under the shared deploy lock and its running Google credentials now match the installed bundle; loopback auth 200/anonymous inventory 401 and all four original services were reverified. Canonical Google sign-in remains unqualified. With owner approval, the External application was published in Production with basic identity and Gmail read-only scopes, the canonical homepage and the existing LPST privacy policy. Google verification remains pending, with its unverified-app warning and 100-user cap for restricted scopes. Application sign-in remains limited to verified `@lepetitsaintthomas.com` identities; the approved mailbox change accepts Google mailboxes from any domain while retaining ownership and read-only scope checks. It is not deployed yet. Existing Gmail refresh tokens require new consent when changing OAuth clients; preserve connections, collected documents and the Gmail encryption key.

On 2026-10-05, Pulumi created the protected `lpst-mercurial-invoice-screening` Worker and its production endpoint in Cloudflare account `d25599071664f759e06d5b4d57a6e15b`. The saved plan excluded the existing Kuma commands and created only those two resources; all other resources stayed unchanged. The endpoint is `https://lpst-mercurial-invoice-screening.maxime-brmd.workers.dev/screen`, with preview URLs and source logging disabled. Live checks returned health 200, invalid method 405, anonymous POST 401, authenticated invalid input 400 and query-bearing URL 404 without inference. One subsequent full-page synthetic invoice inference returned the expected complete-page classification in 1,312 ms; this proves integration, not real-document accuracy. Hetzner's existing Node runtime also reached the Worker's health and anonymous denial boundaries. Updated state/configuration and the private Worker key are retained in the owner's encrypted `mercurial-20261005/worker-state-recovery.tar.age` recovery archive. Application cutover and real managed Google sign-in remain pending.

Managed Auth is enabled in the separate Frankfurt project `lpst-mercurial-auth` (`frosty-mode-72245750`), production branch `br-orange-flower-b2tm5oea`, database `neondb`. Its base URL is `https://ep-blue-bar-b2hoxcib.neonauth.c-6.eu-central-1.aws.neon.tech/neondb/auth`. Pulumi configured the new organization-owned Google client there on 2026-10-06; its Neon callback and both original callbacks remain registered. An isolated Auth child proved that valid email OTP still creates a session while password sign-in is disabled. The child and fixtures were removed. Mercurial therefore requires its own Google authentication proof in addition to a fresh managed session; real corporate Google sign-in remains a cutover gate.

The original runtime configuration was recovered privately and archived with age encryption. Its Gmail encryption key successfully decrypted both retained token values. All eight live migration checksums match the committed SQL, and a read-only issuer preflight found zero local `neon-auth` account bindings. The deployed container verified the retained 27 users, nine Google accounts and nine Gmail connections without changing production business rows. Full runtime environment and SSH-key secrets were encrypted in the adopted Pulumi configuration, verified by a private round trip and installed through the saved refreshed runtime plan. The 35-file image-rollout recovery archive passed its encrypted restore check. The owner's private `mercurial-20261005/execution.json` owns those recovery locations and detailed attestations; DNS cutover and activation of the new organization-owned Google client remain pending.

## Retained resources and data

- Neon business project `restless-bread-12145487`, Frankfurt, PostgreSQL 18; default branch `production` (`br-misty-wind-b100tfdf`), no expiration. Retain its database, private originals, local users, establishment memberships and Gmail connections.
- The Auth project is separate from that business database. The original project's existing empty `neon_auth` scaffold and internal roles prevented managed activation; all temporary schema/privilege adjustments were reverted and independently compared with the baseline. Do not repair vendor-owned roles or replace the retained business database to enable Auth.
- Hetzner production server `168428319`, CPX22/nbg1, IPv4 `188.245.18.89`. Reuse its protected imported Pulumi resources and `/opt/lpst` contract; never create a replacement stack from the example.
- Keep all eight committed Prisma migrations unchanged. Code uses `Mercurial*` models and `/api/mercurial` routes; physical `v2_*` tables remain mapped for data compatibility. This rename does not recreate tables or reimport business data.
- The old Python/Docling `invoice-evidence` service and shadow endpoint are removed. They were custom legacy processing, and were unused by the current importer. Historical prototype documentation is retained as history only.

## Managed Neon Auth

Use the provisioned Auth project while retaining the independent business `DATABASE_URL`. Keep password signup/sign-in, magic links, phone, anonymous accounts and other OAuth providers disabled, and configure only the existing custom Google client. Trust only the canonical Mercurial origin. Local development may use its separately configured loopback origin; production requires HTTPS and has no preview origins or credentials. Retain the managed callback for continuity:

```text
{NEON_AUTH_BASE_URL}/callback/google
```

Neon's current API has no separate email-OTP disable switch. An isolated test with a delivered, signed webhook and a valid OTP established that `email_and_password.enabled=false` does not disable OTP. A Google account link alone cannot prove which method created a session. Do not remove Mercurial's proof guard based on password flags, an invalid OTP rejection or a zero-session snapshot. Inspect only safe configuration fields because plugin/OAuth responses can contain stored credentials. Anonymous Data API JWTs do not create Auth sessions, and Mercurial does not accept those bearer tokens. See [Neon Auth API management](https://neon.com/docs/auth/guides/manage-auth-api) and [email OTP prerequisites](https://neon.com/docs/auth/guides/plugins/email-otp).

Mercurial starts Google OAuth on its original canonical callback, with sealed browser state, nonce and S256 PKCE. It exchanges the code at Google's fixed endpoint and verifies the RS256 ID token against Google's fixed JWKS, including issuer, audience, expiry, nonce and verified corporate email. It then uses the official Neon SDK's Google ID-token sign-in with an empty request-local cookie jar. A fresh managed session and exclusive Google account must match that exact token, subject and email before local identity binding or cookie publication. The signed, HTTP-only `__Host-mercurial.google_session` proof is bound to the managed issuer, app origin, user, session ID and token digest; it expires no later than the managed session or seven days. Each application authorization requires both a fresh managed session and this matching proof. Direct Neon OTP/social/verifier sessions cannot mint it. Neon remains the sole user/session authority.

Neon supplies `NEON_AUTH_BASE_URL` including its `/auth` path. Set a private random `NEON_AUTH_COOKIE_SECRET` of at least 32 characters and `AUTH_ALLOWED_DOMAIN=lepetitsaintthomas.com`. Managed issuer+subject bindings map to existing local users only when their verified email and recorded Google account ID agree. New managed identities never replace existing memberships or Gmail state. Legacy Better Auth browser sessions require Google sign-in again; do not reset local users, delete legacy tables or replace the Gmail encryption key.

Keep the same `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Neon and the app. The app uses them for the Google proof exchange and **separate Gmail read-only consent**, with the original callbacks:

```text
https://mercurial.lepetitsaintthomas.com/api/auth/callback/google
https://mercurial.lepetitsaintthomas.com/api/mailboxes/google/callback
```

Use `MERCURIAL_URL=https://mercurial.lepetitsaintthomas.com` so Gmail redirects cannot inherit an upstream Auth origin or request Host. Preserve `GMAIL_TOKEN_ENCRYPTION_KEY`, R2 credentials, original locators, extraction provider/model/effort and the verified buyer configuration. Never print runtime secrets or commit environment files.

## Organization Google OAuth

`infra/src/mercurial-google.ts` verifies the existing project ID, numeric project number and parent organization before enabling `gmail.googleapis.com` through a protected retained `gcp.projects.Service`. It creates no Google project or workforce/IAP client. The operator needs Google Application Default Credentials with read access to that project and permission to enable its APIs. Authenticate as the corporate project administrator, not an unrelated personal account.

Google's supported API does not create a general External Web OAuth client for Gmail/Sign-in with Google. The former IAP OAuth Admin API was shut down on 2026-03-19 and its clients were IAP-only; `gcp.iam.OauthClient` instead serves Workforce Identity Federation and Cloud Platform scope. The External application's Web client, audience and consent configuration therefore require a one-time owner bootstrap in Google Auth Platform. See [Google's API notice](https://docs.cloud.google.com/iap/docs/programmatic-oauth-clients) and [Pulumi's IAM client contract](https://www.pulumi.com/registry/packages/gcp/api-docs/iam/oauthclient/). The owner authorized this one-time bootstrap on 2026-10-06; credentials and deployment remain managed through Pulumi.

Create the Web client in `mercurial-510806` with exactly the three callback URLs above, and only the canonical Mercurial JavaScript origin if one is configured. Retain an **External** audience so an authenticated corporate user can connect any Google mailbox. App login independently enforces the verified corporate domain. The Gmail grant requests only `https://www.googleapis.com/auth/gmail.readonly`; login uses basic identity scopes. Google's Testing status restricts test users and expires Gmail refresh tokens after seven days; a Production app with unverified restricted scopes has Google's warning and user cap until verification. Complete the appropriate production/verification configuration before claiming unrestricted mailbox activation. See [Google's audience rules](https://support.google.com/cloud/answer/15549945?hl=en).

The owner selected the existing [Le Petit Saint Thomas privacy policy](https://lepetitsaintthomas.com/mentions-legales) on 2026-10-06. Google branding now uses that public URL and the canonical Mercurial homepage; the sign-in page links to the same policy. The existing policy describes the restaurant website. Any Google verification request must accurately describe Mercurial's Gmail document processing and its configured processors rather than treating the URL alone as verification.

Download the Web client JSON once into an ignored owner-only file and import it into the adopted local encrypted `prod` stack from private stdin:

```sh
pulumi config set --path mercurialGoogle.enabled true --stack prod
pulumi config set --path mercurialGoogle.reconcileGeneration REVIEWED_GENERATION --stack prod
pulumi config set mercurialGoogleOAuthClient --secret --raw --stack prod < /absolute/private/client.json
```

Without the client secret, `mercurialGoogle` only enables Gmail and emits the expected bootstrap contract with `clientConfigured=false`. With it, Pulumi validates the JSON project/client prefix, exact callbacks and optional origin, then sends the same client to the retained Neon Google provider and the existing secret runtime bundle. No credential is interpolated into command arguments, source or public stack outputs. The local Neon command requires an authenticated official `neon` CLI; it checks that Google is the sole provider, updates only that provider and verifies the client ID and exposed secret suffix. Neon masks stored secrets as four stars plus their final four characters, so readback cannot prove the complete secret; canonical Google sign-in remains an activation gate. Its managed project/branch are fixed to the separate Auth project above. The runtime depends on that reconciliation and preserves the business database, Gmail encryption key and corporate sign-in policy.

Increment the reconciliation generation for a reviewed provider update, save/apply the refreshed plan and verify Neon readback privately. `pulumi refresh` cannot inspect the remote state behind a Command resource by itself. Runtime installation starts no containers: complete the digest rollout to load new credentials, then verify canonical Google sign-in and new Gmail consent before enabling schedules. Retain the old client and encrypted runtime recovery for rollback until acceptance.

## Pulumi and runtime installation

Use the existing passphrase-encrypted local `prod` state and provider credentials; leave `PULUMI_STACK` unset. The [stack example](../../infra/Pulumi.prod.yaml.example) describes three optional settings:

- `mercurialScreening` enables the protected `lpst-mercurial-invoice-screening` Worker and its production `workers.dev` endpoint. Provide the account's **existing** Workers subdomain and the separate secret `mercurialClefKey`. Pulumi never creates/replaces the account subdomain; previews and source logging are disabled.
- `mercurialRuntime` enables the protected retained SSH Command on the existing Hetzner host. Supply its independently verified pinned host key, a reconciliation generation, secret `mercurialRuntimeSshPrivateKey`, and full literal secret `mercurialRuntimeEnv`. It installs `/opt/lpst/env/mercurial.env` through secret stdin under the shared deploy lock.
- `mercurialGoogle` enables Gmail in the verified organization-owned project. Its optional secret `mercurialGoogleOAuthClient` drives managed Neon and runtime credentials as described above. Runtime installation must already be configured before supplying that client.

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

`.github/workflows/deploy-mercurial.yml` builds an amd64 image under `lepetitsaintthomas/mercurial`, waits for green CI on the exact `main` commit, and rolls out its immutable digest under the shared lock. The main-restricted `mercurial` GitHub environment needs the four `HETZNER_*` SSH secrets; registry secrets stay repository-scoped like the other apps. Manual dispatch remains a deliberate CI-gate override on `main`. Its explicit `publish_only=true` manual mode emits a validated immutable image reference and skips all SSH, deployment and public probes; normal runs retain strict deployment and HTTPS checks. Shared config must be reconciled first. No Compose `down` is used. Failed container rollouts restore image refs under the deploy helper; a later workflow public-health failure does not automatically roll back a successful helper rollout.

Initial activation needs the canonical DNS window because the existing Caddy deployment uses HTTP/TLS-ALPN certificate issuance and the browser must return from Google to the canonical host:

1. Qualify the complete Docker artifact, Google proof flow and exact reviewed commit in CI. Record the current Vercel artifact, exact CNAME/TTL and other four app digests. Keep Gmail schedules disabled for the controlled window.
2. Disable the Mercurial deploy workflow before merging the initial migration, so its push cannot activate an unqualified route. After green CI on the exact merged `main` commit, enable it and dispatch `publish_only=true`. Record the qualified digest; this mode performs no host activation.
3. Install the reviewed privileged helper separately, reconcile only the intended Pulumi runtime command with its saved `--refresh` plan, and verify capacity, protected IP assignment and the existing apps. Install the published digest with `/opt/lpst/scripts/deploy-service.sh mercurial <immutable-ref>`. Require loopback `/api/auth/ok`=200 and anonymous inventory=401 before moving traffic.
4. Replace only the OVH Mercurial record as described below. Wait for authoritative and public resolvers, then verify Caddy issuance and trusted HTTPS with canonical SNI, including `curl --resolve` if needed. Never disable certificate validation.
5. Sign in through the canonical host with the owner's corporate Google identity. Verify the same local user, memberships, existing private PDF retrieval and Gmail connection visibility. Temporarily enable `MERCURIAL_VERIFY_RUNTIME=1` for the authenticated synthetic Linux PDF diagnostic; it accepts no external PDF or AI request. Verify native text, PNG/JPEG rendering and layout, then return the flag to `0` through the runtime installer. Check memory/OOM status and the other four services.
6. After DNS settles, dispatch the normal deployment with `publish_only=false` and require its public auth 200/anonymous inventory 401 checks. Enable Gmail scheduling only after provider access qualification and removal of the old Vercel schedule. If canonical TLS, Google identity or private data checks fail, restore the recorded Vercel route/artifact and leave schedules off until the rollback is verified.

Synthetic checks never qualify real provider accuracy or financial admission. Retain both endpoints through DNS cache draining, and record actual completion separately from prepared code.

## Clef screening

Set both `MERCURIAL_CLEF_URL` (the Pulumi output) and `MERCURIAL_CLEF_KEY` (the matching secret) to enable it; omit both to disable it. Explicit empty/partial values fail closed. Each PDF page is rendered as JPEG in a bounded child process. Clef receives the full document's pages and server-configured buyer identity, with at most four pages, 4 MiB per image and 8 MiB total decoded images. Larger documents stop visibly; no prefix, remote image or silent truncation is submitted. The app enforces a 15-second request budget and validates complete page membership.

The private persisted receipt contains source/image hashes and normalized document type, buyer role, readability and token usage. It neither rewrites extracted rows nor admits prices. Financial extraction and current evidence/tenant checks retain authority; classification confidence is not source proof. No new provider traffic is performed by the offline qualification suite.

## DNS, schedules and recovery

At OVH record the exact current `mercurial` CNAME (`9afdc362bb02935b.vercel-dns-017.com.`, TTL 300), then replace only that record with an A record for `188.245.18.89`, TTL 300, after the offline/loopback gates above pass. Preserve other web/mail/NS/DS records. The canonical Google check follows this controlled DNS change. Require Caddy issuance and strict public HTTPS; the normal deploy workflow requires `/api/auth/ok`=200 and anonymous `/api/mercurial/inventories`=401. Enable scheduled production health checks only once the Mercurial runtime is qualified.

Daily Gmail sync lives in `.github/workflows/mercurial-mailboxes.yml` at 03:00 UTC. Provision `MERCURIAL_CRON_SECRET` in the `mercurial` environment with the same value as runtime `GMAIL_CRON_SECRET`; set repository variable `MERCURIAL_CRON_ENABLED=true` only after cutover and provider access qualification. Both manual and scheduled runs are gated; disabling the variable stops future collection/draining. Gmail callbacks, manual sync, uploads and retries can also dispatch extraction, so account for them during any controlled provider test.

For an app rollback, use the previous immutable digest and retain the same Neon data and managed-auth bindings. For initial hosting rollback, restore the recorded Vercel CNAME and previous Vercel artifact with its original auth setup; existing business data and Gmail remain intact. Do not reset Neon to a stale branch or remove current originals. Retire Vercel deploy/cron credentials and artifacts only after the successful Hetzner cutover is recorded and the recovery path is accepted.
