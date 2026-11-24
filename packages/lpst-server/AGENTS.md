# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Blocked dates (calendar availability) API

Admins can block specific calendar days (holidays, e.g. "Noël"); the booking frontend consumes these to hide unavailable dates. Follows the standard DDD layering (domain / application `blockedDate` / infrastructure / presentation).

- **Model:** `BlockedDate` in `prisma/schema.prisma` — one row per blocked day, `date` is a unique `@db.Date`. Ranges are expanded into individual rows (idempotent via `createMany({ skipDuplicates: true })` on the unique `date`).
- **Migration:** `20250703000000_add_blocked_dates` (created offline via `prisma migrate diff` since no dev DB is reachable in CI/sandbox; apply to prod with the normal deploy step).
- **Routes** (`/blocked-dates`):
  - `GET /blocked-dates?from=&to=` — **PUBLIC** (no auth), what the calendar reads.
  - `POST /blocked-dates` — **admin only** (`isAuthenticated`); body `{ date }` / `{ from, to }` / `{ dates: [...] }` plus optional `reason`. Idempotent.
  - `DELETE /blocked-dates/:date` — **admin only**; unblock one day.
- Dates are `YYYY-MM-DD` (UTC); ranges are capped at 366 days. This API only stores explicit admin-blocked days; the recurring weekly closures are not rows here but `SERVICE_WINDOWS` in `createBooking` (below), with the calendar mirroring them.

## Restaurant service hours (booking validation)

`src/application/booking/commandHandlers/create-booking.ts` holds `SERVICE_WINDOWS`, the weekday-keyed table of open services in **Europe/Paris**: closed Monday and Tuesday, Wednesday–Saturday lunch 12:15–13:45 + dinner 19:30–21:00, Sunday lunch only. It mirrors the site's published hours (`packages/lpst-restaurant/messages/{fr,en}.json` and its `src/lib/structured-data.ts`) — there is no shared lib, so an hours change has to touch the table, the form's slot groups and the advertised copy together (see the root `AGENTS.md`).

- Wired as a zod `.refine` on the RESTAURANT schema's `arrivalDate`, so an out-of-service instant rejects through the usual zod → `ValidationError` path and the API answers **400**, not 500. Closed weekdays are simply absent from the table.
- Evaluated with the already-imported `moment-timezone` in `Europe/Paris`, so the submitted instant is judged as Paris wall-clock time — clients must build it that way (the restaurant site uses `src/lib/arrival-date.ts` for exactly this).
- The CATERING schema is deliberately unrestricted: traiteur events are off-site, so no `arrivalDate` is required and no day/time limit applies.
- Covered by the `service hours` block in the colocated `src/application/booking/commandHandlers/create-booking.test.ts`.

## Admin auth flow (admin.lepetitsaintthomas.com)

The admin UI lives in `packages/lpst-admin` on its own subdomain. Cookies are same-site across `*.lepetitsaintthomas.com` (session cookie stays `sameSite: 'lax'`), but CORS is per-origin — `https://admin.lepetitsaintthomas.com` and `http://localhost:3001` (admin dev) are in the hardcoded `allowedOrigins` list in `src/presentation/app.ts`. OAuth login/logout redirects go to `ADMIN_CLIENT_URL` (see `src/infrastructure/auth/config.ts`), falling back to `${CLIENT_URL}/admin`, which the restaurant site permanently redirects to the admin host with query strings preserved — so the flow works before and after the box gets the new env var.

## Menu storage during migration

`Menu.pdfUrl` can contain legacy S3 and R2 asset URLs at the same time. Use `src/infrastructure/storage/object-key.ts` when deriving a deletion key: it checks the storage origin and decodes exactly once (literal `%20` in a key must survive). Keep `AWS_S3_BUCKET` for recognizing old URLs when enabling the complete `STORAGE_*` configuration documented in `.env.example`. The adapter/signing and authenticated HTTP route contracts are covered by `src/infrastructure/storage/{s3,object-key}.test.ts` and `src/presentation/http/routes/menu.test.ts`.

`/menu/files/menus/*.pdf` is the public read-only delivery route for private R2 menus behind the assets Caddy host. Mount it before API CORS/session middleware: PDF CORS permits GET/HEAD without credentials and exposes range/cache headers. Keep key decoding exactly once, stream backpressure/client-abort cleanup and the fixed menu-bucket boundary. `src/presentation/http/routes/menu-files.test.ts` exercises the real HTTP app and S3 commands; the colocated Hetzner assets suite exercises the actual Caddy route and credential stripping.

Rollback asset reads use `node dist/assets-server.js`, not the normal migration/ application startup. `src/presentation/assets-app.ts` initializes only storage and logging; business paths return 503 while the app role stays NOLOGIN. The runbook's section 8a defines the separate loopback-only process and shared-lock procedure. Its colocated `assets-app.test.ts` blocks application-container/OAuth/SMTP imports and proves PDF reads still work without those credentials or a database.

## HTTP handlers and integration fixtures

- Express 4 does not handle returned promises. Register asynchronous routes through `src/presentation/http/handle-async-route.ts`; its real HTTP regression tests verify rejection forwarding and successful responses.
- `buildApp` accepts an optional `sessionStore` for integration tests. Production defaults to PostgreSQL; fixtures inject a real `express-session` MemoryStore while retaining Passport/routes. `src/test-support/dependencies.ts` supplies complete typed contracts and throws if an unconfigured dependency is called.
- `test` runs Vitest coverage after `test:typecheck` uses the workspace TypeScript compiler. Production keeps TS 4.9; `tsconfig.json` and `postbuild` exclude colocated tests and every `test-support` directory from `dist/`. Keep support assets under that directory name so both exclusions apply.
