# Next.js 16 Best-Practices Audit — Le Clos du Petit Saint Thomas

**Date:** 2026-06-02 · **Next.js:** 16.2.1 (docs verified against 16.2.7)
**Method:** Next.js DevTools MCP (`init` → `nextjs_index`/`nextjs_call get_routes/get_errors` on a live dev server) + the `next-best-practices` skill reference set + authoritative `nextjs_docs` lookups (proxy, JSON-LD). Docs-first per the MCP mandate.

---

## Fixed (best-practice deviations)

1. **`middleware.ts` → `proxy.ts`** (v16 rename). The dev server emitted `⚠ The "middleware" file convention is deprecated. Please use "proxy" instead.` Per the official `proxy.js` doc, the file "must export a single function, either as a **default export** or named `proxy`" — next-intl's `export default createMiddleware(routing)` qualifies, so the rename is content-free. Verified: fresh dev server shows **no deprecation warning** and logs `proxy.ts: 64ms`; build shows `ƒ Proxy (Middleware)`.

2. **JSON-LD XSS hardening.** `StructuredData.tsx` now escapes `<` → `<` in the serialized payload, exactly as the official JSON-LD guide recommends (`JSON.stringify(data).replace(/</g, "\\u003c")`). Note: the guide also confirms our **native `<script type="application/ld+json">` is the correct choice** ("not executable code, a native `<script>` tag is the right choice here") — i.e. `next/script` would be wrong for JSON-LD.

3. **Raw `<img>` → `next/image`** for the logo in `Nav.tsx` and `HeroSection.tsx` (Footer already did). Cleared the `@next/next/no-img-element` lint warnings and added explicit `width`/`height` (no CLS) + `decoding`/`loading`. Verified next/image passes the SVG through directly (`data-nimg="1"`, raw `src`, no `/_next/image` optimizer call — the optimizer 400s on SVG without `dangerouslyAllowSVG`, which next/image correctly avoids for SVG).

4. **Error/Not-Found boundaries added** (were all missing):
   - `app/[locale]/not-found.tsx` — localized 404 (Nav/Footer + home link).
   - `app/[locale]/[...rest]/page.tsx` — catch-all calling `notFound()` so *unmatched* URLs render the localized 404 instead of the framework default (next-intl pattern; the root `app/` has no layout, so a root `not-found` can't render here).
   - `app/[locale]/error.tsx` — client error boundary with `reset()`.
   - `app/global-error.tsx` — client root fallback with its own `<html>/<body>` (bilingual static copy; i18n provider unavailable at that level).
   - Verified: `/en/random`, `/fr-random`, and invalid housing slugs all return **HTTP 404** with localized custom content.

---

## Verified compliant (no change)

- **Async APIs:** every page/layout `await`s `params` (v15+ compliant). No sync `params`/`searchParams`/`cookies`/`headers` access.
- **RSC boundaries:** no async Client Components; all Server→Client props are JSON-serializable (`getContent()` returns plain objects; `t.raw("sections")` is plain JSON). Client components read locale via `useLocale()`, not via non-serializable props.
- **Metadata:** `generateMetadata` only in Server Components; `metadataBase` set; per-page canonical + `hreflang` (fr/en/x-default); OpenGraph/Twitter present.
- **Suspense:** no `useSearchParams` anywhere; `usePathname` (LocaleSwitcher) is fine under the `generateStaticParams`'d `[locale]` segment.
- **Fonts:** Instrument Serif via `next/font/google` (variable, subset, weights, `display: swap`).
- **Self-hosting:** `output: "standalone"`; Dockerfile copies `public/` + `.next/static`; docker-compose healthchecks `/`.
- **Routes:** `sitemap.ts` + `robots.ts` use the metadata-route conventions. No `route.ts` handlers needed (no API surface).

---

## Intentional deviations (documented, kept)

- **Inter self-hosted via `@font-face`** in `globals.css` (not `next/font/local`). Intentional: the Inter binary + the tuned `size-adjust` "Inter Placeholder" fallback pixel-match the original Framer bundle's line-wrap metrics. It is still self-hosted (the core perf win); migrating to `next/font/local` would change fallback metrics and break the pixel-match. Low priority.
- **Google Maps `<iframe>`** (contact page) instead of `@next/third-parties` `GoogleMapsEmbed`. The third-parties component requires a Maps API key; our `pb=` share-embed needs none and already sets `loading="lazy"` + `referrerPolicy`. Acceptable.

---

## Evidence

- Dev server (`next dev`, Turbopack): no middleware/deprecation warnings after rename; `get_routes` enumerated the app router tree; `get_errors` clean (no browser session).
- `npm run check`: 0 errors (1 pre-existing `.cmp/` tooling warning, not app code). `npm run test:i18n`: 194 keys in parity.
- Production standalone smoke test: logos render via next/image (SVG passthrough), localized 404s across unmatched + invalid-slug paths, all HTTP 404.
