# Mercurial

Mercurial is the restaurant inventory and invoice application at
[mercurial.lepetitsaintthomas.com](https://mercurial.lepetitsaintthomas.com).
Its deployment uses Docker on the shared Hetzner host, Pulumi, Neon PostgreSQL,
app-managed Google OAuth and Better Auth sessions, and an authenticated Cloudflare Clef Worker.
This app uses Node 22 and the root-pinned pnpm.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm mercurial:dev
pnpm mercurial:typecheck
pnpm mercurial:verify:database
pnpm mercurial:build
pnpm mercurial:verify:deployment
```

See [production operations](../../docs/operations/mercurial-production.md),
[Mercurial operations](../../docs/mercurial/mercurial-operations.md) and
[HTTP contracts](../../docs/mercurial/mercurial-api.md). Imported auth/database/UI
packages live in `libs/mercurial`; their package names are `@lpst/mercurial-*`.
Private original documents and credentials belong in ignored `.local` paths.
CI uses synthetic data; passing CI does not qualify live extraction accuracy.

The current schema has twenty application tables with unversioned names. Apply
committed Prisma migrations; never use `db push`. The eight historical migrations
retain their original names and checksums. The ninth cleanup migration requires
empty retired tables and a matching application image; older images cannot serve
this schema. Private originals use R2, and separate Gmail consent immediately
binds a mailbox to the authenticated owner workspace.
