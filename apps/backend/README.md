# Le Petit Saint Thomas - API

Express + Prisma (PostgreSQL) REST API, TypeScript clean architecture (domain / application / infrastructure / presentation). Lives in the monorepo's pnpm workspace — install from the repo root with `pnpm install`; common commands are in the root `README.md`.

## Router

- Auth: login with Google OAuth2 (passport-google-oauth20), restricted to `@lepetitsaintthomas.com` accounts — see `docs/GOOGLE_OAUTH_SETUP.md`.

- Booking: store and retrieve booking data and sending an email to the customer when they perform a booking at the restaurant or wine bar. A `RESTAURANT` booking is rejected with a 400 unless its `arrivalDate` falls inside a service window (evaluated in `Europe/Paris`); `CATERING` is unrestricted — see `AGENTS.md`.

- Blocked dates: admin-managed calendar availability, consumed by the booking frontend (see `AGENTS.md`).

- Menu / Announcement: admin-managed content served to the restaurant site.

- Gift card: gift-card orders.

- Contact: contact-form submissions (email).

- Newsletter subscription.

- Make: helper endpoints for the Make.com automation (PayPal gift-card flow).

## Public submission limits

One in-process limiter per API app protects only `POST /contact`, `POST /booking` and `POST /newsletterSubscription`, before any command mail or repository work. All three share rolling quotas: 10 admissions per IP per 15 minutes, 100 per IP per 24 hours, 3 per normalized visitor email per hour, 10 per email per 24 hours, and 200 admissions globally per hour. Email keys use trimmed, lowercase values; this quota targets visitor addresses, not the shared owner notification inbox.

Identical submissions to the same route are suppressed for 15 minutes, including retries from another IP. Fingerprints use the route's consumed flat command fields in fixed order and normalized email; ignored JSON extras and property order cannot bypass suppression. Only fixed-size hashes and bounded timestamps are retained. IP, recipient and fingerprint entries together are capped at 10,000 active keys; expired keys are reclaimed, and an admission requiring more capacity fails closed atomically.

Rejections return `429` with a `Retry-After` in seconds until every violated quota and required capacity can release. They consume no quota and trigger no command effects. Quotas are reserved synchronously on admission and remain charged if later validation or delivery fails, since effects may already have occurred. The command validators, including Paris restaurant service hours, still run normally. Admin reads, health and preflight requests do not consume this budget.

Client identity comes exclusively from Express `req.ip`. Production trusts one proxy hop, relying on the existing Caddy and loopback-only backend exposure; forwarding headers from direct clients are ignored outside production. Keep that network boundary intact. Counters are local to one process and reset on restart; multiple API processes would each have independent budgets and require a shared atomic store to enforce these thresholds across instances.

## Tests

`pnpm nx run backend:test` runs the jest suite in `tests/` (`jest.config.cjs`): the booking, contact and newsletter mail flows exercised end-to-end against an in-process SMTP server, asserting on the actual messages delivered. These are the real guard on nodemailer runtime behaviour — `@types/nodemailer` is pinned to v6 for the TS 4.8 toolchain while nodemailer itself is v9 (see the root `AGENTS.md` "Sharp edges"). Watch mode: `test:watch`.

## Deployment

CI and deploys run from the root `.github/workflows/`: `ci.yml` (Nx affected) plus `deploy-backend.yml`, path-filtered to this app and gated on a green `ci.yml` run for the same commit (manual `workflow_dispatch` bypasses the gate) — see the root README "CI / deploy". Production runs the Docker Hub image (`lepetitsaintthomas/backend`) alongside Postgres via `docker-compose.yml`, copied to `~/backend` on the EC2 host by the deploy. `.env.production` is not copied — it was never committed; the box's `/home/ubuntu/backend/.env.production` is the source of truth.

The image builds from the monorepo root context so dependencies resolve through the workspace's `pnpm-lock.yaml` (`docker-compose.localhost.yml` already points its build context there):

```bash
docker build -f apps/backend/Dockerfile .   # from the repo root
```
