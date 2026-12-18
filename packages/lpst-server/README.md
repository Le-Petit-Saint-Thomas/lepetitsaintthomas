# lpst-server

The API behind the two sites and the backoffice: Effect v4 on Cloudflare Workers, Cloudflare D1 through Drizzle (`@effect/sql-d1` + `drizzle-orm/effect-d1`), native Cloudflare R2 binding for menu PDFs, Better Auth for backoffice sign-in (Google Workspace + passkeys), and Gmail REST API via `@distilled.cloud/gcp` with Google Workspace Domain-Wide Delegation for emails rendered by [`lpst-emails`](../lpst-emails).

## Routes

| Route | Who | What |
| --- | --- | --- |
| `POST /booking`, `/contact`, `/newsletterSubscription` | Visitors | The public forms. Each sends its emails; bookings and subscriptions are recorded. Rate-limited together in D1 (`SubmissionBudget`); with `TURNSTILE_SECRET_KEY` set, each needs a valid Turnstile token (`turnstileToken`, 403 otherwise) |
| `GET /booking`, `GET /booking/export/emails` | Backoffice | A page of bookings; the guests' addresses as CSV |
| `GET /menu/public`, `/menu/public/:type` | Visitors | The published menus |
| `GET /menu`, `PUT /menu/:type`, `PATCH /menu/:type/toggle`, `DELETE /menu/:type` | Backoffice | Upload a menu's PDF to R2, publish it, remove it |
| `GET /menu/files/menus/…pdf` (`assets.*/menus/…pdf`) | Visitors | A menu's PDF from the private R2 bucket, with byte ranges, ETag caching, and cookie stripping |
| `GET /announcement/public` · `GET`/`PUT /announcement`, `PATCH /announcement/toggle` | Visitors · Backoffice | The site's announcement |
| `GET /blocked-dates` · `POST /blocked-dates`, `DELETE /blocked-dates/:date` | Visitors · Backoffice | The days no booking is taken |
| `POST /gift-card`, `POST /make/decode-name` | The Make scenario | Issue a gift card after a PayPal payment (dedicated key, atomic D1 daily sequence counter) |
| `/auth/*` | Backoffice | Better Auth: Google sign-in, passkeys, session, sign-out |
| `GET /health` | Monitoring, rollouts | `OK` |

## Layout

```
src/
  worker.ts                Cloudflare Worker entrypoint (`api.*` + `assets.*` rewrite + D1/R2 bindings)
  main.ts                  local Bun dev server (local SQLite behind D1 adapter + local R2 shim)
  app/                     the routes, shared HTTP helpers, CORS and security headers, layers composition
  auth/                    Better Auth's options, generated SQLite/D1 tables, and admin check
  booking/, contact/, menu/, announcement/, blocked-dates/, gift-card/
                           one folder per subject: a service (Context.Service) and its Layer
  submissions/             D1-backed sliding-window rate limit and Turnstile check
  mail/, storage/          Gmail REST API (`@distilled.cloud/gcp` + DWD) and native R2 storage binding
  shared/                  D1 client & Drizzle, local D1 adapter, local migrations, tables, settings, field checks
drizzle/                   SQLite/D1 migrations applied automatically by Alchemy on deploy
scripts/                   Better Auth schema generator (`auth-schema.ts`) and Postgres-to-D1 export converter (`pg-to-d1-sql.ts`)
test/                      zero-Docker integration & unit tests against real SQLite behind the D1 adapter
```

## Running it

```sh
cp .env.example .env.localhost     # then fill it in
bun run dev                        # http://localhost:4000, restarts on change (zero Docker!)
bun run test
```

## Changing the database

Edit `src/shared/schema.ts`, then run `bun run db:generate` to write a new SQLite/D1 migration directory into `drizzle/`. Alchemy (`packages/lpst-infra/src/api.stack.ts`) applies pending `drizzle/<timestamp>_<name>/migration.sql` files automatically on deploy. After changing Better Auth's options or upgrading Better Auth, run `bun run auth:schema` first (CI fails when `src/auth/schema.generated.ts` is out of date).
