# lpst-server: agent notes

What the code does not say by itself. The README lists the routes and the layout.

- **The HTTP contract is frozen.** The sites, the backoffice and the Make scenario call these paths with these bodies and read these answers. Changing a path, a field or a status is a change on both sides, released together. The tests in `test/` pin the contract.
- **Service hours live in three places that must agree**: `src/booking/service-hours.ts` (judged on Europe/Paris's clock, so a booking's instant is Paris wall-clock time on every device), the reservation form's slots in `lpst-restaurant`, and the advertised hours (the site's messages and structured data). Closed Monday and Tuesday; Sunday is lunch only. Catering requests are unrestricted.
- **Request bodies are read by hand** (`src/shared/fields.ts`), every problem collected before refusing. The public forms' rate limit hashes a fixed list of fields per form (`src/submissions/limit.ts`): when a form's fields change, change its list. The limit is in memory: it resets on restart and assumes one instance.
- **The visitor's address** (`addressOf` in `src/app/routes.ts`) is the peer Caddy wrote as the last `x-forwarded-for` entry; Cloudflare's `cf-connecting-ip` is believed only when that peer is the loopback, i.e. the request came through the tunnel. Better Auth is handed the same address in a header the router sets itself.
- **Booking and contact emails leave before the row is written**, on purpose: a request nobody was told about is not kept.
- **Gift cards are not idempotent**: a replayed call issues another card. Never replay a customer's Make run as a test. Make sends the whole PayPal IPN as a JSON string in `paymentDate`; `parsePayPalDate` reads its `payment_date` and nothing else.
- **Menu PDFs**: the bucket is private. Stored URLs start with `STORAGE_PUBLIC_BASE_URL` and are served by `/menu/files`. A key is decoded exactly once (a literal `%20` in a key must survive), and only URLs under the public base are ever deleted (`src/menu/object-key.ts`).
- **Better Auth runs on its own small node-postgres pool** (it awaits queries, which the Effect driver does not offer) and in its own Postgres schema, `auth`. Only verified `@lepetitsaintthomas.com` addresses can exist as users (`databaseHooks` in `src/auth/options.ts`), and the domain is checked again on every request. Google's callback keeps the previous server's path, `/auth/google/callback`, which the router hands to Better Auth's own.
- **Origin and CSRF checks are stated in the options** because Better Auth turns them off under `NODE_ENV=test`; without that, the tests would not exercise them.
- **Response headers are set by a global router middleware** (`EdgeLive` in `src/app/server.ts`). `HttpRouter.serve`'s own `middleware` option runs after the response is written: headers set there are lost.
- **Tests run on Node (Vitest), the server on Bun.** Keep `src/` free of Bun-only APIs apart from the entry points.
