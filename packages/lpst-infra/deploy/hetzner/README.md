# Shared Hetzner runtime

These files are what is installed on the server under `/opt/lpst`: the compose file, Caddy, and the rollout, backup and restore scripts.

## Host files and routing

| Path | Purpose |
| --- | --- |
| `/opt/lpst/compose.yaml` | Backend API (`backend`), PostgreSQL (`postgres`), and optional Cloudflare Tunnel (`tunnel`, profile `tunnel`) in Compose project `lpst` |
| `/opt/lpst/Caddyfile`, `/etc/caddy/Caddyfile` | Shared routing source and host Caddy configuration |
| `/opt/lpst/image-refs.env` | Backend Docker Hub digest (`BACKEND_IMAGE`); parsed as data |
| `/opt/lpst/env/{backend,postgres,tunnel}.env` | Private runtime environment files (mode 0600) |
| `/opt/lpst/scripts/` | Installed rollout, health, backup and isolated restore commands |
| `/opt/lpst/env/backup.env` | Separate private EU R2 credentials and public age recipient, owned by `deploy`, mode 0600 |
| `/opt/lpst/data/postgres` | Persistent PostgreSQL data, outside configuration/history |
| `/opt/lpst/deploy.lock` | One lock for deployments, configuration, backups and isolated restores |
| `/opt/lpst/state/last-backup-success` | Atomic Unix UTC upload-completion timestamp, mode 0600 |
| `/opt/lpst/state/backup.*`, `/opt/lpst/state/restore.*` | Private transient ciphertext and diagnostics; removed on handled exit |
| `/opt/lpst/state/deploy.*` | Temporary, unique image transactions; removed on exit |
| `/opt/lpst/staging/config.*` | Unique configuration uploads |
| `/var/lib/lpst/config-history/config.*` | Root-private snapshots of installed/previous configuration |
| `/usr/local/sbin/lpst-apply-config` | Trusted root-owned configuration installer, installed in Task 9 |

The three web applications (`lepetitsaintthomas.com`, `admin.lepetitsaintthomas.com`, `leclosdupetitsaintthomas.com`) run on Cloudflare Workers deployed via Alchemy (`packages/lpst-infra/src/workers.stack.ts`), not as Docker containers on Hetzner. Hetzner hosts only PostgreSQL, the API backend, the optional Cloudflare Tunnel, and Caddy for API/asset proxying and legacy redirects.

| Service / Public URL | Loopback / network | Container port | Memory limit |
| --- | --- | --- | --- |
| `https://api.lepetitsaintthomas.com` (`backend`) | `127.0.0.1:4000` | 4000 | 512 MiB |
| `https://assets.lepetitsaintthomas.com` (`/menus/*` reads) | `127.0.0.1:4000` (rewritten to `/menu/files/menus/*`) | 4000 | 512 MiB |
| PostgreSQL (`postgres`) | No host port | 5432 | 768 MiB |
| Cloudflare Tunnel (`tunnel`, profile `tunnel`) | `network_mode: host` (reaches Caddy on loopback) | — | 128 MiB |

`https://assets.lepetitsaintthomas.com` reaches Hetzner through OVH DNS (or the Cloudflare Tunnel once edge DNS is enabled). Caddy forwards only GET/HEAD/OPTIONS `/menus/*` to the backend's read-only PDF route, which streams from private EU R2 with separate CORS and no sessions. It strips Cookie/Authorization/Set-Cookie; other paths and writes cannot reach the backend on this host. During rollback the normal backend stays stopped/NOLOGIN; the runbook's section 8a starts `node dist/assets-server.js` from the reviewed backend image as a separate loopback-only process. It serves PDFs without initializing database sessions, OAuth, SMTP or migrations; application paths remain 503. Rehearse that command before cutover and retain R2/asset routing while URLs need it. R2 has no public custom domain or `r2.dev` access. Caddy retains legacy `www` and `restaurant-petit-st-thomas.com` redirects and security headers, and supplies proxy headers for backend secure sessions. Public TLS/auth and database reads are verified during rehearsal/cutover; loopback HTTP health alone does not establish them.

All services restart unless stopped and rotate three 10 MB JSON logs. PostgreSQL stays on `15.3-alpine` for the initial restore; Task 9 checks the source and records the resolved digest. Backend receives its env file through `env_file` (plus a read-only mount at `/repo/apps/backend/.env.production` retained only for the legacy rollback target). Keep its session/Google credentials and canonical URLs. Web application runtime configuration (`API_URL`, `SITE_URL`, Turnstile/analytics keys) is injected via Alchemy Cloudflare Worker bindings in `packages/lpst-infra/src/workers.stack.ts`.

## Configuration installation

Task 9's operator installs the reviewed `scripts/apply-config.sh` independently as `/usr/local/sbin/lpst-apply-config` (`root:root`, 0755) and permits `deploy` to sudo only that entrypoint. Keep sudo environment reset enabled; do not grant `SETENV` or preserve `LPST_*`, shell startup variables or arbitrary commands. The helper never updates its privileged copy from staging and never executes staged scripts. Its `LPST_ROOT`, `LPST_CADDY_CONFIG` and `LPST_CONFIG_HISTORY` overrides allow the offline tests to stay within temporary directories; normal sudo uses host defaults.

Transfer filled environment files privately before installation. Copy `compose.yaml`, `Caddyfile`, the five rollout/config/health/backup/restore shell scripts into a fresh directory created with `mktemp -d /opt/lpst/staging/config.XXXXXXXX`. On the **first** installation only, include `image-refs.env` containing the real `BACKEND_IMAGE` build digest. Subsequent config uploads must omit it; backend rollouts own the live image reference. `BACKEND_IMAGE` is required. Missing refs, unknown keys, tags and duplicate refs fail installation.

```bash
sudo /usr/local/sbin/lpst-apply-config /opt/lpst/staging/config.UNIQUE_ID
```

The helper takes the shared lock, snapshots staging privately without following symlinks, restricts allowed files, checks shell syntax and runs Compose `config --quiet`. It adapts/validates Caddy as the unprivileged `caddy` user, passing the private snapshot over stdin and keeping validation state in a temporary home directory. Only the inline `security_headers` snippet may be imported; external imports, environment substitutions, file/network log writers and explicit storage are rejected before provisioning. Use default console logging and daemon TLS storage. Changes needing those features require an explicit installer policy update.

The helper then atomically installs each file. It retains previous files and restores them if installation or Caddy reload fails. Failed copying never renames a partial temporary file over installed configuration, and failed recovery is reported for operator attention. It reloads Caddy only when its configuration changed. It neither copies secrets nor starts/recreates containers. Compose changes needing recreation are applied through explicit service rollouts.

For the initial restore, the operator starts only PostgreSQL using the installed Compose file and refs, and leaves the backend stopped until data verification:

```bash
docker compose -p lpst -f /opt/lpst/compose.yaml \
  --env-file /opt/lpst/image-refs.env up -d --no-deps postgres
```

Do not run this bootstrap step as part of an ordinary configuration update. Keep configuration history for recovery; manage its retention separately from database data.

### Upgrading from the legacy 4-service Hetzner layout

`/usr/local/sbin/lpst-apply-config` is never self-updated from staging, and the backend-only `apply-config.sh` / `deploy-service.sh` strictly accept only `BACKEND_IMAGE` in `/opt/lpst/image-refs.env` (failing with `Unknown image state key` on legacy `RESTAURANT_IMAGE`, `ADMIN_IMAGE`, or `HOUSING_IMAGE` lines). When migrating a host that previously ran the four-service Docker layout:

1. **Wait until Cloudflare Workers serve live traffic** on `lepetitsaintthomas.com`, `admin.lepetitsaintthomas.com`, and `leclosdupetitsaintthomas.com` (the new `Caddyfile` drops those three web vhosts; see [the pre-merge / first-cutover runbook](../../README.md#pre-merge-and-first-cutover-runbook-workers-migration) for Pulumi DNS -> Alchemy Worker Custom Domain ordering).
2. **Add `PROXY_TRUST_SECRET`** to `/opt/lpst/env/backend.env` (`deploy:deploy`, mode `0600`), matching the GitHub environment secret injected into `lpst-restaurant` and `lpst-housing`.
3. **Update `/usr/local/sbin/lpst-apply-config` and `/opt/lpst/image-refs.env` in lockstep** as `root` while holding `/opt/lpst/deploy.lock` (`flock -x /opt/lpst/deploy.lock`):
   - Replace `/usr/local/sbin/lpst-apply-config` (`root:root`, mode `0755`) from the reviewed `scripts/apply-config.sh`.
   - Prune `/opt/lpst/image-refs.env` to the single `BACKEND_IMAGE=lepetitsaintthomas/backend@sha256:...` line while preserving `deploy:deploy` ownership and mode `0600`.
   - Doing either half alone breaks deployment: pruning `image-refs.env` before replacing the helper fails `deploy-hetzner-config.yml`, while installing the new `deploy-service.sh` before pruning `image-refs.env` fails the next `backend` rollout with `Unknown image state key`.
4. **Apply the updated host configuration** (`deploy-hetzner-config.yml` or `sudo /usr/local/sbin/lpst-apply-config <stage>`), then stop and remove the retired `restaurant`, `admin`, and `housing` Docker containers individually (never use `docker compose down`).

## Service deployment

```bash
/opt/lpst/scripts/deploy-service.sh backend \
  lepetitsaintthomas/backend@sha256:REPLACE_WITH_64_LOWERCASE_HEX_CHARACTERS
/opt/lpst/scripts/check-service.sh backend
```

Only `backend` and its exact Docker Hub repository (`lepetitsaintthomas/backend`) are accepted; web applications deploy to Cloudflare Workers via Alchemy rather than Hetzner Docker. A rollout holds `flock` while reading refs, validating, pulling, committing state, starting just that service and checking health. Image state is replaced atomically and inherited image variables cannot override it. Service startup uses [`up -d --no-deps`](https://docs.docker.com/reference/cli/docker/compose/up/) and retains unrelated services, PostgreSQL, volumes and previous images.

A failed pull leaves state untouched. Failed startup/health or a handled termination restores previous refs and attempts the previous image; the deployment still exits nonzero. Failed recovery reports operator attention. Image rollback cannot undo database migrations. After pulling the candidate and before changing image refs, a backend rollout requires a new completed encrypted R2 backup, using its inherited lock descriptor. Any dump/encryption/upload failure aborts before startup, even when the existing marker is recent. Keep migrations compatible with the previous image. SIGKILL/power loss cannot run shell traps; retained config/images and the later recovery runbook cover that case.

Health checks probe backend loopback `http://127.0.0.1:4000/health`, accepting 2xx/3xx. Checks discard response bodies and never follow redirects. The timeout is 120 seconds maximum; `LPST_HEALTH_TIMEOUT_SECONDS=1..120` can shorten diagnostics.

## Docker image retention

Successful app rollouts run image cleanup while holding `/opt/lpst/deploy.lock`. Each app keeps its current digest and its previous deployed image, recorded by the local `<repository>:lpst-rollback` tag. The private `/opt/lpst/state/image-retention-<service>.env` record binds `CURRENT_IMAGE` and `ROLLBACK_IMAGE` to the healthy deployment before updating the tag. A retry repairs the tag from that record, and reapplying the same digest preserves the recorded previous image. If saved refs belong to a candidate interrupted before its health check, the next different-digest deployment retains the last recorded healthy image as its rollback. Cleanup touches only the deployed app's exact repository and also retains every image referenced by a running or stopped container; it never prunes volumes, PostgreSQL or other repositories.

A failed candidate changes no retention record or rollback tag and triggers no cleanup. A cleanup failure fails the deployment command for operator attention but leaves the healthy candidate running. Missing or mismatched records defer same-digest cleanup: a legacy install or interruption between committing refs and recording retention cannot prove which unused image was last healthy. Wait for the next successful image change or bootstrap the record's two literal fields from reviewed current/previous repository digests under the shared lock, with mode 0600 and the runtime directory's owner; the next cleanup repairs the tag. Do not infer a rollback from image creation times.

Root-run rollouts preserve the runtime directory's owner and mode 0600 on `image-refs.env`, including rollback, so the `deploy` backup timer can still read it.

## Encrypted database backups and isolated recovery

`backup-db.sh` reads `/opt/lpst/env/backup.env` as literal data, not shell code. Use [the example](env/backup.env.example), with the EU endpoint, region `auto`, private `lpst-db-backups` bucket, its own bucket-scoped credentials and one public age recipient. The private identity stays in off-server recovery storage and is supplied only for restoration. Menu credentials, ambient AWS profiles/session tokens and EC2 roles cannot redirect a backup. The bucket's 30-day expiration is defined in `packages/lpst-infra/src/cloudflare.ts`; this command never deletes retained backups. Docker exec uses an empty private CLI configuration within the backup transaction, so the timer can keep `ProtectHome=true` without reading registry credentials.

```bash
/opt/lpst/scripts/backup-db.sh
```

The whole configured PostgreSQL database is dumped in [custom format](https://www.postgresql.org/docs/15/app-pgdump.html), including all schemas, session data, migration history, sequences and large objects. Plaintext passes directly from `pg_dump` into [age](https://github.com/FiloSottile/age). Only ciphertext is staged in a private temporary directory; the complete pipeline must succeed before [upload](https://docs.aws.amazon.com/cli/latest/reference/s3/cp.html). Objects use unique UTC `postgres/YYYY-MM-DD/YYYYMMDDTHHMMSSZ-ID.dump.age` keys. After successful upload the marker is atomically replaced with completion seconds since the Unix epoch. Dump, encryption, upload or handled interruption leaves its previous value intact. Reserve disk for one encrypted dump. SIGKILL/power loss can leave ciphertext/private diagnostics in `state/backup.*`; inspect and remove those after confirming no operation holds the lock. Stage failures produce generic errors, without printing credentials or row contents.

Task 9's operator installs the reviewed `systemd/lpst-db-backup.{service,timer}` as root-owned units under `/etc/systemd/system`, then reloads systemd. Enable the timer only after the target database is restored, backup credentials are installed and a first backup/recovery succeeds. It runs on every UTC hour with persistent catch-up after downtime. The service runs as `deploy`, has Docker access, uses private temporary files and a 15-minute timeout, and fails visibly in the journal. Staged configuration cannot install privileged units; unit changes use the trusted operator path. Task 7 adds external missing/stale-marker checks.

Recovery requires a new isolated database name of at most 63 lowercase ASCII letters/digits/underscores, starting with a letter or underscore. Download a trusted encrypted archive privately and temporarily supply an identity owned by the caller with mode 0600 or 0400:

```bash
AGE_BACKUP_IDENTITY_FILE=/secure/temporary-recovery-identity \
  /opt/lpst/scripts/restore-db.sh /secure/downloaded.dump.age recovery_check
```

The command takes the shared lock, reads the configured live database from the PostgreSQL container, refuses that name and maintenance databases, and creates a new target from `template0`. It refuses an existing target. Decryption streams into [`pg_restore --exit-on-error --single-transaction`](https://www.postgresql.org/docs/15/app-pgrestore.html), without a database-creation or cleaning option. Failure removes only the database created by this invocation; success retains it for schema/count/application checks. Remove that isolated database and temporary identity after verification. Neither this recovery check nor an image rollback replaces the live database; stopped-target migration and write-preserving rollback are the later operator runbook's procedures. Logical database dumps do not include cluster roles or host configuration; preserve those recovery materials encrypted off-server too.

## Offline checks

```bash
bun nx run lpst-infra:test:deploy
```

This runs real Bash/flock transactions with Docker/curl/systemctl fakes in temporary directories. Caddy ordinary failures use fakes; validation security regressions use the real Caddy binary and service UID. The runner builds a tool-only fixture image from Node `24.14.1-bookworm-slim` and Caddy `2.11.4`, adding PostgreSQL 15, age and systemd verification tools, with a read-only workspace mount and no container networking during tests. A root Linux runner with `/usr/bin/caddy` and the `caddy` service user, age, PostgreSQL 15 (`initdb` on `PATH`, `postgres` user) and `systemd-analyze` can use the native runner. It verifies units against a disposable filesystem and runs both `*.test.mjs` suites. The recovery fixture starts a private PostgreSQL server on a Unix socket, generates a temporary age identity, checks real schema/table/session/migration/sequence recovery, and rejects a corrupt archive. Only Docker transport and off-server upload are faked; fixture data and identities are deleted afterward. Fixtures never touch live host configuration. The same tests are included in `lpst-infra:test`; Nx inputs include `packages/lpst-infra/deploy/hetzner/**`.

Also run `bash -n` for each script, Compose `config` with populated disposable env/image inputs, and [`caddy validate`](https://caddyserver.com/docs/command-line#caddy-validate) against the shared Caddyfile. Real application image/runtime checks belong to Tasks 7/9. Never print a populated production Compose configuration or env file.

## Migration and single-writer recovery

`scripts/verify-database.sql` emits read-only actual counts and coverage; `scripts/rewrite-menu-urls.sql` accepts quoted psql `old_base` and `new_base` values and changes only their literal matching prefix in one transaction. Transfer SQL separately and run it via `compose exec -T postgres psql -X -v ... -f -`; the config installer's allowed payload does not include it. The Linux runner automatically includes `scripts/rewrite-menu-urls.test.mjs`, using real PostgreSQL 15 to check exact/idempotent rewriting, private aggregate reports and reverse restore with retained post-switch bookings/sessions. Repository checks authorize no operational phase. `restore-db.sh` remains isolated-only; live stopped-target restoration uses the runbook's distinct operator procedure.

## Tests

Run `bun nx run lpst-infra:test:deploy` for the Vitest suites beside the shell scripts and Caddy configuration, including real PostgreSQL migration checks and systemd validation. The runner in `test-support/test-deploy.sh` uses an isolated Linux container when privileged tools are unavailable locally. It mounts source read-only and seeds an anonymous dependency volume from the shared fixture image; host-native dependencies are never used. Workflow contracts live beside their YAML in `.github/workflows/deployment.test.mjs` and run separately with `bun nx run lpst-infra:test:workflows`.
