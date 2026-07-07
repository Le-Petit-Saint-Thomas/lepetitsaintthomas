# Le Petit Saint Thomas - API

Express + Prisma (PostgreSQL) REST API, TypeScript clean architecture (domain / application / infrastructure / presentation). Lives in the monorepo's pnpm workspace — install from the repo root with `pnpm install`; common commands are in the root `README.md`.

## Router

- Auth: login with Google OAuth2 (passport-google-oauth20), restricted to `@lepetitsaintthomas.com` accounts — see `docs/GOOGLE_OAUTH_SETUP.md`.

- Booking: store and retrieve booking data and sending an email to the customer when they perform a booking at the restaurant or wine bar.

- Blocked dates: admin-managed calendar availability, consumed by the booking frontend (see `AGENTS.md`).

- Menu / Announcement: admin-managed content served to the restaurant site.

- Gift card: gift-card orders.

- Contact: contact-form submissions (email).

- Newsletter subscription.

- Make: helper endpoints for the Make.com automation (PayPal gift-card flow).

## Deployment

CI and deploys run from the root `.github/workflows/`: `ci.yml` (Nx affected) plus `deploy-backend.yml`, path-filtered to this app — see the root README "CI / deploy". Production runs the Docker Hub image (`lepetitsaintthomas/backend`) alongside Postgres via `docker-compose.yml`, copied to `~/backend` on the EC2 host by the deploy. `.env.production` is not copied — it was never committed; the box's `/home/ubuntu/backend/.env.production` is the source of truth.

The image builds from the monorepo root context so dependencies resolve through the workspace's `pnpm-lock.yaml` (`docker-compose.localhost.yml` already points its build context there):

```bash
docker build -f apps/backend/Dockerfile .   # from the repo root
```
