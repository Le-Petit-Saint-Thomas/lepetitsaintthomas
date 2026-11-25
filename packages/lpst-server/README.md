# lpst-server

The API behind the two sites and the backoffice: Effect on Bun, PostgreSQL through Drizzle, Better Auth for the backoffice's sign-in, emails from [`lpst-emails`](../lpst-emails).

## Routes

| Route | Who | What |
| --- | --- | --- |
| `POST /booking`, `/contact`, `/newsletterSubscription` | Visitors | The public forms. Each sends its emails; bookings and subscriptions are recorded. Rate-limited together; with `TURNSTILE_SECRET_KEY` set, each needs a valid Turnstile token (`turnstileToken`, 403 otherwise) |
| `GET /booking`, `GET /booking/export/emails` | Backoffice | A page of bookings; the guests' addresses as CSV |
| `GET /menu/public`, `/menu/public/:type` | Visitors | The published menus |
| `GET /menu`, `PUT /menu/:type`, `PATCH /menu/:type/toggle`, `DELETE /menu/:type` | Backoffice | Upload a menu's PDF, publish it, remove it |
| `GET /menu/files/menus/…pdf` | Visitors | A menu's PDF, from the private bucket, with ranges and caching |
| `GET /announcement/public` · `GET`/`PUT /announcement`, `PATCH /announcement/toggle` | Visitors · Backoffice | The site's announcement |
| `GET /blocked-dates` · `POST /blocked-dates`, `DELETE /blocked-dates/:date` | Visitors · Backoffice | The days no booking is taken |
| `POST /gift-card`, `POST /make/decode-name` | The Make scenario | Issue a gift card after a PayPal payment (dedicated key) |
| `/auth/*` | Backoffice | Better Auth: Google sign-in, passkeys, session, sign-out |
| `GET /health` | Monitoring, rollouts | `OK` |

## Layout

```
src/
  main.ts, migrate.ts      entry points: the server; the migrations alone
  app/                     the routes, their shared answers, CORS and security headers, the layers' composition
  auth/                    Better Auth's options, generated tables and the admin check
  booking/, contact/, menu/, announcement/, blocked-dates/, gift-card/
                           one folder per subject: a service (Context.Service) and its Layer
  submissions/             the public forms' shared rate limit and Turnstile check
  mail/, storage/          SMTP and the menus' bucket
  shared/                  database, migrations, tables, settings, field checks
drizzle/                   the migrations the server applies when it starts
test/                      integration tests: real Postgres and SMTP, the routes called as a browser would
```

## Running it

```sh
docker compose -f ../lpst-infra/docker/compose.dev.yaml up --detach --wait
cp .env.example .env.localhost     # then fill it in
bun run dev                        # http://localhost:4000, restarts on change
bun run test
```

## Changing the database

Edit `src/shared/schema.ts`, then `bun run db:generate` writes the migration into `drizzle/`. After changing Better Auth's options or upgrading it, `bun run auth:schema` regenerates its tables first (CI fails when they are out of date).

The first migration is special: it adopts the tables the previous server (Prisma) created, so its statements only create what is missing. Later migrations are Drizzle's output, unedited.
