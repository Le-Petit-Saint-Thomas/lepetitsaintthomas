# website-admin

Admin backoffice for Le Petit Saint Thomas — **admin.lepetitsaintthomas.com**.

Next.js (App Router) app extracted from `packages/lpst-restaurant`'s former `/admin` tree. It serves the admin UI at the root path (`/`, `/bookings`, `/menus`, `/availability`, `/announcement`) and talks to the same backend API (`packages/lpst-server`) with cookie-based Google OAuth sessions. French only — no next-intl (the admin UI is hardcoded French).

The authenticated UI is a persistent-sidebar backoffice (`AdminShell`): one-click section navigation plus a two-property switcher (`src/lib/property.ts`) whose selection persists to localStorage. Every api-hook is still single-tenant (LPST); the second property (Le Clos) is `coming_soon`, so it short-circuits to a `<ComingSoon>` placeholder and fires no data requests until its `status` flips to `live`. See `AGENTS.md` for the seam details.

Shared code lives in the workspace libs:

- `packages/lpst-api-hooks` (`lpst-api-hooks`) — auth/booking/menu/announcement/ blocked-dates SWR hooks, API types, `API_URL` config.
- `packages/lpst-ui` (`lpst-ui`) — button/input/label/switch/spinner/ textarea/date-field/confirm-dialog components + the `cn` util.

Both are raw-TypeScript workspace packages pulled in via `transpilePackages` (next.config.js) and scanned by Tailwind via `@source` in `src/app/globals.css`.

## Develop

Requires **Node ≥ 22.13** for the workspace's pnpm and Vitest tooling. Volta pins **Node 24.14.1** to match CI and backend workspace checks.

```sh
pnpm install                      # repo root
pnpm nx run lpst-admin:dev     # http://localhost:3001 (restaurant dev owns 3000)
```

`.env.development` points `NEXT_PUBLIC_API_URL` at a local backend (`http://localhost:4000`). The backend's CORS allow-list includes `http://localhost:3001`; set `ADMIN_CLIENT_URL=http://localhost:3001` in the backend env for the OAuth flow to land back on the local admin app.

## Build / run

```sh
pnpm nx run lpst-admin:build   # next build (NEXT_PUBLIC_API_URL is baked in)
pnpm nx run lpst-admin:start
```

`NEXT_PUBLIC_API_URL` is inlined at **build** time and the build fails if it is unset (see `packages/lpst-api-hooks/src/config/api.ts`); production uses the committed `.env.production`.

## Tests

`pnpm nx run lpst-admin:test` runs Vitest in the Node environment; `pnpm nx run lpst-admin:test:watch` watches the suites. Tests live beside their implementations: `src/lib/async-action.test.mjs` covers pending-state cleanup and final refreshes, and `src/components/tiptapEditor/tiptap-editor.test.mjs` exercises the installed editor schema's bullet and ordered list commands. Keep the editor suite green when updating Tiptap or ProseMirror dependencies.

## Deploy

`.github/workflows/deploy-website-admin.yml` — same CI-gated pipeline as the other apps: on pushes to main touching this app, `libs/**` or shared workspace files, wait for a green `ci.yml` run for the commit, build the workspace-aware image (`packages/lpst-admin/Dockerfile`, repo-root context, linux/amd64), push `lepetitsaintthomas/web-admin` to Docker Hub, then scp `Caddyfile` + `docker-compose.yml` + `.env.production` to the app's own EC2 box and pull/up + validated Caddy reload over SSH.

Secrets: `EC2_HOST` / `EC2_USERNAME` / `EC2_PRIVATE_KEY` live in the `website-admin` GitHub environment (this app's own instance — it must NOT share a box with the restaurant/housing sites: same `/home/ubuntu/app`, `container_name: app`, port 3000 and `/etc/caddy/Caddyfile` conventions). `DOCKER_USERNAME` / `DOCKER_PASSWORD` resolve from repo-level secrets.

Required infra (not provisioned by the workflow): the EC2 instance (docker, docker-compose, caddy installed — mirror the restaurant box), a DNS record pointing `admin.lepetitsaintthomas.com` at it (Caddy then obtains TLS automatically), and the backend env var `ADMIN_CLIENT_URL=https://admin.lepetitsaintthomas.com` (optional — without it the OAuth flow bounces through the restaurant site's permanent `/admin` redirect).
