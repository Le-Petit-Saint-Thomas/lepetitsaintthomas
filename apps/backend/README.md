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

## Tests

`pnpm nx run backend:test` runs the jest suite in `tests/` (`jest.config.js`): the booking, contact and newsletter mail flows exercised end-to-end against an in-process SMTP server, asserting on the actual messages delivered. These are the real guard on nodemailer runtime behaviour — `@types/nodemailer` is pinned to v6 for the TS 4.8 toolchain while nodemailer itself is v9 (see the root `AGENTS.md` "Sharp edges"). Watch mode: `test:watch`.

## Deployment

CI and deploys run from the root `.github/workflows/`: `ci.yml` (Nx affected) plus `deploy-backend.yml`, path-filtered to this app and gated on a green `ci.yml` run for the same commit (manual `workflow_dispatch` bypasses the gate) — see the root README "CI / deploy". Production runs the Docker Hub image (`lepetitsaintthomas/backend`) alongside Postgres via `docker-compose.yml`, copied to `~/backend` on the EC2 host by the deploy. `.env.production` is not copied — it was never committed; the box's `/home/ubuntu/backend/.env.production` is the source of truth.

The image builds from the monorepo root context so dependencies resolve through the workspace's `pnpm-lock.yaml` (`docker-compose.localhost.yml` already points its build context there):

```bash
docker build -f apps/backend/Dockerfile .   # from the repo root
```
