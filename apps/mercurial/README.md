# Mercurial

Mercurial is the restaurant inventory and invoice application at
https://mercurial.lepetitsaintthomas.com. It runs on Vercel with Neon PostgreSQL
and self-managed Better Auth. This app uses Node 22 and the root-pinned pnpm.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm mercurial:dev
pnpm mercurial:typecheck
pnpm mercurial:test:v2:database
pnpm mercurial:build
pnpm mercurial:verify:deployment
```

See [production operations](../../docs/operations/mercurial-production.md),
[V2 operations](../../docs/mercurial/mercurial-v2-operations.md) and
[HTTP contracts](../../docs/mercurial/mercurial-v2-api.md). Imported auth/database/UI
packages live in `libs/mercurial`; their `@repo/*` namespaces remain stable.
Private original documents and credentials belong in ignored `.local` paths.
CI uses synthetic data; passing CI does not qualify live extraction accuracy.
