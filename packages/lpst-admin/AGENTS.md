# Project agent memory

- **Effect UI (`effect/ui`) + Vite 8 + Cloudflare Workers (`src/worker.ts`).** Follow the strict Effect and Effect UI linting rules in root `oxlint.config.ts` (`effect/*`, `effect-ui/*`, `effecttsgo/*`) with zero inline lint suppressions.
- **Tests run on `bun test --isolate --randomize` (`src/admin.test.ts`).** UI tests use `HtmlPlay`, `TestHost.layer()`, `TestHtmlHost.layer()`, and `HtmlServer.renderToHtml`; Worker entrypoint tests exercise `handleAdminWorkerRequest` directly.
- **Timezone**: all booking dates and day filters format and bucket in `Europe/Paris` (`src/domain/models.ts`) to match the restaurant's France service hours.
- **Headers**: `src/worker.ts` and `public/_headers` both enforce `X-Robots-Tag: noindex, nofollow` and security headers across all routes.
