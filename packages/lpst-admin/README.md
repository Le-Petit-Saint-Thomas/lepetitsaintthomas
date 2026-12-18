# lpst-admin

Admin backoffice for Le Petit Saint Thomas — **admin.lepetitsaintthomas.com**.

Effect UI (`effect/ui`) + Vite 8 application deployed to Cloudflare Workers via Alchemy (`@alchemy.run/cloudflare`, `packages/lpst-infra/src/admin.stack.ts`). It serves the admin UI at the root path (`/`, `/bookings`, `/menus`, `/availability`, `/announcement`) and talks to the backend API (`packages/lpst-server`) with cookie-based Better Auth Google OAuth and passkey sessions. French only.

The authenticated UI is a persistent-sidebar backoffice (`src/App.ts` + `src/views/`): one-click section navigation plus a two-property switcher (`src/domain/models.ts`). Le Clos (`leclos`) currently renders a coming-soon placeholder and fires no data requests until live.

The Worker entrypoint (`src/worker.ts`) serves `/api/health`, `/api/config`, and SPA routes through `lpst-web-server` with `X-Robots-Tag: noindex, nofollow` and standard security headers (reinforced by `public/_headers`).

## Develop

Requires the Bun version in the root `.bun-version`; dependencies install from the repository root with `bun install`.

```sh
bun install                  # repo root
bun nx run lpst-admin:dev    # http://127.0.0.1:3001 (with @effect/ui-devtools on :4774)
```

`.env.development` points `VITE_API_URL` at a local backend (`http://localhost:4000`). The backend's CORS allow-list includes `http://localhost:3001` and `http://127.0.0.1:3001`; set `ADMIN_CLIENT_URL` in the backend env to match the URL you open for the OAuth flow to land back on the local admin app.

## Build / test

```sh
bun nx run lpst-admin:typecheck
bun nx run lpst-admin:test
bun nx run lpst-admin:build
```

`VITE_API_URL` defaults to `.env.production` (`https://api.lepetitsaintthomas.com`) and is passed per stage by `packages/lpst-infra/src/workers.stack.ts`.

## Deploy

Checks and releases run from the root workflow, `.github/workflows/ci.yml`: a merge to `main` that affects this package deploys `packages/lpst-infra/src/admin.stack.ts` to Cloudflare Workers via Alchemy and verifies its public address.
