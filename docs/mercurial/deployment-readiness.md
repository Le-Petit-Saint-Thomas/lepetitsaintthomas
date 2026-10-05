# Mercurial deployment readiness

The current deployment contract is owned by [production operations](../operations/mercurial-production.md): Docker on the shared Hetzner host, the adopted Pulumi stack, Neon PostgreSQL, managed Neon Auth and private Cloudflare Clef screening. Historical Vercel/Docling prototype assumptions no longer describe this service.

Before rollout, run the database-enabled app suite, typecheck, Worker synthetic suite, offline Pulumi tests, isolated Linux deployment suite and actual amd64 Docker build. The Docker build verifies the packaged standalone server, PDF reader/native canvas/fonts, authentication refusals and safe logs with synthetic values. Production secrets never enter the image.

Live acceptance still requires a real Google sign-in mapping to the retained user/membership, existing Gmail connection visibility, private original retrieval, the authenticated synthetic PDF diagnostic on the actual Hetzner container, and strict HTTPS after the OVH record change. Disable the diagnostic afterward. Keep daily Gmail automation disabled until the cutover and provider configuration are qualified.

Clef sees complete JPEG pages and configured buyer identity. It supplies private screening decisions only. Its four-page limit is enforced before financial inference; no prefix is silently submitted. Financial evidence, tenancy, price admission, inventory immutability and original retention still follow [Mercurial operations](mercurial-operations.md).

Collect JSON operator logs from the container's stdout/stderr using the existing `operator-log-v1` schema and request IDs. Logs contain opaque references and bounded diagnostics, never source text, credentials, provider response bodies or object locators. A successful synthetic suite establishes packaging and behavior, not live model accuracy.
