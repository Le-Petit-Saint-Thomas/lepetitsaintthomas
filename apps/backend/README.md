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
