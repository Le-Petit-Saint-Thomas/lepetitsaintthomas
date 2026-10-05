# Mercurial production migration

Goal: import the latest deployed Preview version into the organization monorepo and serve only production at `mercurial.lepetitsaintthomas.com` using existing Neon data and Better Auth identities.

Architecture: `apps/mercurial`, `libs/mercurial/*`, unchanged package namespaces, Node 22 runtime, root pnpm, Vercel CLI deployments gated by organization CI. Preserve private R2 originals, Gmail encryption keys, provider configuration, Neon branch data and the application authentication policy. No V1 business copy.

1. Freeze the deployed source snapshot and import all relevant Git histories.
2. Adapt workspace paths and build/test scripts; preserve runtime behavior.
3. Add production-only CI/CD and operator documentation.
4. Verify disposable database migrations, app/evidence tests, types, artifact packaging, repository checks and dependency audit; review the final diff.
5. Move Vercel environment scopes, Google callbacks and Neon branch metadata to production. Configure the OVH CNAME and publish the verified source.
6. Verify public HTTPS, Better Auth and actual Vercel PDF runtime; remove preview configuration after successful cutover and record evidence and rollback.

Review focus: secrets excluded; tenant/auth rules unchanged; tracing paths follow pnpm layout; existing apps unaffected; no expiration or preview dependency; CI gate precedes production deployment and committed migrations are retained.
