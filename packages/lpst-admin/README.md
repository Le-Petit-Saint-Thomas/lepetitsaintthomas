# website-admin

Admin backoffice for Le Petit Saint Thomas — **admin.lepetitsaintthomas.com**.

Next.js (App Router) app extracted from `packages/lpst-restaurant`'s former `/admin` tree. It serves the admin UI at the root path (`/`, `/bookings`, `/menus`, `/availability`, `/announcement`) and talks to the same backend API (`packages/lpst-server`) with cookie-based Google OAuth sessions. French only — no next-intl (the admin UI is hardcoded French).

The authenticated UI is a persistent-sidebar backoffice (`AdminShell`): one-click section navigation plus a two-property switcher (`src/lib/property.ts`) whose selection persists to localStorage. Every api-hook is still single-tenant (LPST); the second property (Le Clos) is `coming_soon`, so it short-circuits to a `<ComingSoon>` placeholder and fires no data requests until its `status` flips to `live`. See `AGENTS.md` for the seam details.

Shared code lives in the workspace libs:

- `packages/lpst-api-hooks` (`lpst-api-hooks`) — auth/booking/menu/announcement/ blocked-dates SWR hooks, API types, `API_URL` config.
- `packages/lpst-ui` (`lpst-ui`) — button/input/label/switch/spinner/ textarea/date-field/confirm-dialog components + the `cn` util.

Both are raw-TypeScript workspace packages pulled in via `transpilePackages` (next.config.js) and scanned by Tailwind via `@source` in `src/app/globals.css`.

## Develop

Requires Node 26 and the Bun version in the root `.bun-version`; dependencies install from the repository root with `bun install`.

```sh
bun install                      # repo root
bun nx run lpst-admin:dev     # http://localhost:3001 (restaurant dev owns 3000)
```

`.env.development` points `NEXT_PUBLIC_API_URL` at a local backend (`http://localhost:4000`). The backend's CORS allow-list includes `http://localhost:3001`; set `ADMIN_CLIENT_URL=http://localhost:3001` in the backend env for the OAuth flow to land back on the local admin app.

## Build / run

```sh
bun nx run lpst-admin:build   # next build (NEXT_PUBLIC_API_URL is baked in)
bun nx run lpst-admin:start
```

`NEXT_PUBLIC_API_URL` is inlined at **build** time and the build fails if it is unset (see `packages/lpst-api-hooks/src/config/api.ts`); production uses the committed `.env.production`.

## Tests

`bun nx run lpst-admin:test` runs Vitest in the Node environment; `bun nx run lpst-admin:test:watch` watches the suites. Tests live beside their implementations: `src/lib/async-action.test.mjs` covers pending-state cleanup and final refreshes, and `src/components/tiptapEditor/tiptap-editor.test.mjs` exercises the installed editor schema's bullet and ordered list commands. Keep the editor suite green when updating Tiptap or ProseMirror dependencies.

## Deploy

Checks and releases run from the root workflow, `.github/workflows/ci.yml`: a merge to `main` that affects this site builds its image (`packages/lpst-infra/docker/web.Dockerfile`), deploys it and checks its public address. See the root README.
