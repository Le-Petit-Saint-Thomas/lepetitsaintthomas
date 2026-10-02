# Shared Hetzner runtime

These files prepare the target; production activation is Task 10. The migration
[design](../../docs/superpowers/specs/2026-10-02-aws-to-hetzner-r2-migration-design.md)
and [plan](../../docs/superpowers/plans/2026-10-02-aws-to-hetzner-r2-migration.md)
define provisioning/rehearsal and the later backup/cutover gates.

## Host files and routing

| Path | Purpose |
| --- | --- |
| `/opt/lpst/compose.yaml` | Five services in Compose project `lpst` |
| `/opt/lpst/Caddyfile`, `/etc/caddy/Caddyfile` | Shared routing source and host Caddy configuration |
| `/opt/lpst/image-refs.env` | Four current Docker Hub digest references; parsed as data |
| `/opt/lpst/env/{backend,postgres,restaurant,admin,housing}.env` | Private runtime environment files (mode 0600) |
| `/opt/lpst/scripts/` | Installed service deployment and loopback check commands |
| `/opt/lpst/data/postgres` | Persistent PostgreSQL data, outside configuration/history |
| `/opt/lpst/deploy.lock` | One lock for deployments, configuration and future backups |
| `/opt/lpst/state/deploy.*` | Temporary, unique image transactions; removed on exit |
| `/opt/lpst/staging/config.*` | Unique configuration uploads |
| `/var/lib/lpst/config-history/config.*` | Root-private snapshots of installed/previous configuration |
| `/usr/local/sbin/lpst-apply-config` | Trusted root-owned configuration installer, installed in Task 9 |

| Public URL | Loopback destination | Container port | Memory limit |
| --- | --- | --- | --- |
| `https://lepetitsaintthomas.com` | `127.0.0.1:3000` | 80 | 768 MiB |
| `https://admin.lepetitsaintthomas.com` | `127.0.0.1:3001` | 80 | 512 MiB |
| `https://leclosdupetitsaintthomas.com` | `127.0.0.1:3002` | 3000, user `node` | 768 MiB |
| `https://api.lepetitsaintthomas.com` | `127.0.0.1:4000` | 4000 | 512 MiB |
| PostgreSQL | No host port | 5432 | 768 MiB |

`https://assets.lepetitsaintthomas.com` is served by R2. Caddy retains canonical
and legacy domain redirects and website security headers, and supplies proxy
headers for backend secure sessions. The restaurant image keeps its `/admin`
redirects with path/query intact. Public TLS/auth and database reads are verified
during rehearsal/cutover; loopback HTTP health alone does not establish them.

All services restart unless stopped and rotate three 10 MB JSON logs. PostgreSQL
stays on `15.3-alpine` for the initial restore; Task 9 checks the source and records
the resolved digest. Backend receives its env file both through `env_file` and a
read-only mount at `/repo/apps/backend/.env.production` for its migration command.
Keep its session/Google credentials and canonical URLs. Frontend public API URLs
must be set during image builds, rather than through runtime env files.

## Configuration installation

Task 9's operator installs the reviewed `scripts/apply-config.sh` independently as
`/usr/local/sbin/lpst-apply-config` (`root:root`, 0755) and permits `deploy` to sudo
only that entrypoint. Keep sudo environment reset enabled; do not grant `SETENV`
or preserve `LPST_*`, shell startup variables or arbitrary commands. The helper
never updates its privileged copy from staging and never executes staged scripts.
Its `LPST_ROOT`, `LPST_CADDY_CONFIG` and `LPST_CONFIG_HISTORY` overrides allow the
offline tests to stay within temporary directories; normal sudo uses host defaults.

Transfer filled environment files privately before installation. Copy `compose.yaml`,
`Caddyfile` and the three `scripts/*.sh` into a fresh directory created with
`mktemp -d /opt/lpst/staging/config.XXXXXXXX`. On the **first** installation only,
include `image-refs.env` containing all four real build digests. Subsequent config
uploads must omit it; app rollouts own live image references.

```bash
sudo /usr/local/sbin/lpst-apply-config /opt/lpst/staging/config.UNIQUE_ID
```

The helper takes the shared lock, snapshots staging privately without following
symlinks, restricts allowed files, checks shell syntax and runs Compose `config --quiet`.
It adapts/validates Caddy as the unprivileged `caddy` user, passing the private
snapshot over stdin and keeping validation state in a temporary home directory.
Only the inline `security_headers` snippet may be imported; external imports,
environment substitutions, file/network log writers and explicit storage are
rejected before provisioning. Use default console logging and daemon TLS storage.
Changes needing those features require an explicit installer policy update.

The helper then atomically installs each file. It retains previous files and
restores them if installation or Caddy reload fails. Failed copying never renames
a partial temporary file over installed configuration, and failed recovery is
reported for operator attention. It reloads Caddy only when
its configuration changed. It neither copies secrets nor starts/recreates containers.
Compose changes needing recreation are applied through explicit service rollouts.

For the initial restore, the operator starts only PostgreSQL using the installed
Compose file and refs, and leaves the backend stopped until data verification:

```bash
docker compose -p lpst -f /opt/lpst/compose.yaml \
  --env-file /opt/lpst/image-refs.env up -d --no-deps postgres
```

Do not run this bootstrap step as part of an ordinary configuration update. Keep
configuration history for recovery; manage its retention separately from database data.

## Service deployment

```bash
/opt/lpst/scripts/deploy-service.sh admin \
  lepetitsaintthomas/web-admin@sha256:REPLACE_WITH_64_LOWERCASE_HEX_CHARACTERS
/opt/lpst/scripts/check-service.sh admin
```

Only `backend`, `restaurant`, `admin`, `housing` and their exact Docker Hub
repositories are accepted. A rollout holds `flock` while reading refs, validating,
pulling, committing state, starting just that service and checking health. Image
state is replaced atomically and inherited image variables cannot override it.
Service startup uses [`up -d --no-deps`](https://docs.docker.com/reference/cli/docker/compose/up/)
and retains unrelated services, PostgreSQL, volumes and previous images.

A failed pull leaves state untouched. Failed startup/health or a handled termination
restores previous refs and attempts the previous image; the deployment still exits
nonzero. Failed recovery reports operator attention. Image rollback cannot undo
database migrations; compatible migrations and the fresh backend backup hook are
Task 6's required addition before operational deployment. SIGKILL/power loss cannot
run shell traps; retained config/images and the later recovery runbook cover that case.

Health checks use backend `/health` and each website `/`, accept 2xx/3xx, discard
response bodies and never follow redirects to public EC2 targets. The timeout is
120 seconds maximum; `LPST_HEALTH_TIMEOUT_SECONDS=1..120` can shorten diagnostics.

## Offline checks

```bash
pnpm nx run infra:test:deploy
```

This runs real Bash/flock transactions with Docker/curl/systemctl fakes in temporary
directories. Caddy ordinary failures use fakes; validation security regressions use
the real Caddy binary and service UID. The runner builds a tool-only fixture image
from Node `24.14.1-slim` and Caddy `2.11.4` with a read-only workspace mount and no
container networking during tests. A root Linux runner with `/usr/bin/caddy` and
the `caddy` service user can run `node --test deploy/hetzner/tests/deployment.test.mjs`
directly. Fixtures never touch live host configuration.
The same tests are included in `infra:test`; Nx inputs include `deploy/hetzner/**`.

Also run `bash -n` for each script, Compose `config` with populated disposable
env/image inputs, and [`caddy validate`](https://caddyserver.com/docs/command-line#caddy-validate)
against the shared Caddyfile. Real application image/runtime checks belong to
Tasks 7/9. Never print a populated production Compose configuration or env file.
