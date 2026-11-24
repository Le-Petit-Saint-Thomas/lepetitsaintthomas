# Releasing the rebuilt server

The first release of `lpst-server` on Effect, Drizzle and Better Auth replaces the Express server in place: same image repository (`lepetitsaintthomas/backend`), same compose service (`backend`), same port, same routes. This page is what to do around that one release. After it, releases are the ordinary merge to `main`.

## What changes for people

- **Backoffice users sign in again**, once. Their accounts are carried over (same Google identity); only the old session cookies stop working.
- **Passkeys** become available: after a Google sign-in, "Ajouter une clé d'accès" on the backoffice's home page registers one for that device.
- Nothing changes for visitors, the reservation forms, the menus or Make.

## Before merging

1. **Add the one new setting** to `/opt/lpst/env/backend.env` on the server (mode 0600, owner `deploy`):

   ```sh
   BETTER_AUTH_SECRET=<openssl rand -base64 32>
   ```

   `SERVER_URL` and `ADMIN_CLIENT_URL` must already be there (`https://api.lepetitsaintthomas.com`, `https://admin.lepetitsaintthomas.com`): in production the server refuses to start without them. `SESSION_KEY`, `CLIENT_URL`, `AWS_REGION` and `AWS_S3_BUCKET` are no longer read and can be removed afterwards.

2. **Check the Google OAuth client** still lists `https://api.lepetitsaintthomas.com/auth/google/callback` as an authorized redirect URI. It is the address the old server used; the new one keeps it, so nothing needs changing.

3. **Deploy order.** The backoffice and the API are released by the same merge, the API first. Between the two rollouts (a few minutes) the old backoffice cannot sign in against the new API. Merge outside service hours.

## The release

Merging to `main` releases the API first. Its rollout:

1. takes a fresh encrypted database backup (the existing rollout script does, under the deploy lock);
2. starts the new image, which applies its migration before listening:
   - the application tables are adopted as they are (every statement only creates what is missing);
   - a new `auth` schema is created for Better Auth, and each row of the old `"User"` table becomes an `auth.user` with its Google account linked;
   - the old `"User"`, `"session"` and `_prisma_migrations` tables are left in place, unused;
3. is checked on the server's loopback, then over public HTTPS.

If the new container is not healthy (a missing setting, for example), the rollout restores the previous image by itself and the release fails loudly. The migration is additive, so the old server runs unchanged on the migrated database.

## Checking it

- `https://api.lepetitsaintthomas.com/health` answers `OK`.
- `https://api.lepetitsaintthomas.com/menu/public` lists the active menus; a menu PDF opens from the restaurant's site.
- Sign in to the backoffice with Google; bookings, menus, the announcement and availability load.
- Register a passkey, sign out, sign in with it.
- Send a reservation from the site to yourself: both emails arrive, in their new layout (same wording, React Email templates).
- Make: wait for the next real gift-card payment, or check the scenario's last run. Do not replay a customer's run: issuing is not idempotent.

## Rolling back

Re-run the previous release's image by digest on the server:

```sh
/opt/lpst/scripts/deploy-service.sh backend lepetitsaintthomas/backend@sha256:<previous digest>
```

The previous digest is in the last successful release's log and in `/opt/lpst/state/image-retention-backend.env`. The old server ignores the `auth` schema; backoffice users sign in again with its sessions. Roll the backoffice back the same way (`admin`, `lepetitsaintthomas/web-admin@…`), since the new one talks to Better Auth.

## Later

Once the new server has run for a while, the unused tables can be dropped in a migration of their own (`"User"`, `"session"`, `_prisma_migrations`), after a backup.
