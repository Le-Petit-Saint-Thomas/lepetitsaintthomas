# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.

## Blocked dates (calendar availability) API

Admins can block specific calendar days (holidays, e.g. "Noël"); the booking frontend
consumes these to hide unavailable dates. Follows the standard DDD layering
(domain / application `blockedDate` / infrastructure / presentation).

- **Model:** `BlockedDate` in `prisma/schema.prisma` — one row per blocked day, `date`
  is a unique `@db.Date`. Ranges are expanded into individual rows (idempotent via
  `createMany({ skipDuplicates: true })` on the unique `date`).
- **Migration:** `20250703000000_add_blocked_dates` (created offline via `prisma migrate diff`
  since no dev DB is reachable in CI/sandbox; apply to prod with the normal deploy step).
- **Routes** (`/blocked-dates`):
  - `GET /blocked-dates?from=&to=` — **PUBLIC** (no auth), what the calendar reads.
  - `POST /blocked-dates` — **admin only** (`isAuthenticated`); body `{ date }` /
    `{ from, to }` / `{ dates: [...] }` plus optional `reason`. Idempotent.
  - `DELETE /blocked-dates/:date` — **admin only**; unblock one day.
- Dates are `YYYY-MM-DD` (UTC); ranges are capped at 366 days. "Default closed" weekdays
  are still handled on the frontend — this API only stores explicit admin-blocked days.

## Admin auth flow (admin.lepetitsaintthomas.com)

The admin UI lives in `apps/website-admin` on its own subdomain. Cookies are
same-site across `*.lepetitsaintthomas.com` (session cookie stays
`sameSite: 'lax'`), but CORS is per-origin — `https://admin.lepetitsaintthomas.com`
and `http://localhost:3001` (admin dev) are in the hardcoded `allowedOrigins`
list in `src/presentation/app.ts`. OAuth login/logout redirects go to
`ADMIN_CLIENT_URL` (see `src/infrastructure/auth/config.ts`), falling back to
`${CLIENT_URL}/admin`, which the restaurant site permanently redirects to the
admin host with query strings preserved — so the flow works before and after
the box gets the new env var.
