import { BunHttpServer } from '@effect/platform-bun';
import { Config, Effect, Layer } from 'effect';
import { HttpRouter, HttpServerRequest, HttpServerResponse } from 'effect/http';

import { AnnouncementsLive } from '#announcement/announcements.ts';
import { json } from '#app/http.ts';
import { RoutesLive } from '#app/routes.ts';
import { AuthLive } from '#auth/auth.ts';
import { BlockedDatesLive } from '#blocked-dates/blocked-dates.ts';
import { BookingsLive } from '#booking/bookings.ts';
import { MessagesLive } from '#contact/messages.ts';
import { GiftCardsLive } from '#gift-card/gift-cards.ts';
import { MailerLive } from '#mail/mailer.ts';
import { MenusLive } from '#menu/menus.ts';
import { DatabaseLive } from '#shared/database.ts';
import { MigrationsLive } from '#shared/migrations.ts';
import { allowedOrigins } from '#shared/settings.ts';
import { StorageLive } from '#storage/storage.ts';
import { SubmissionLimit } from '#submissions/limit.ts';
import { TurnstileLive } from '#submissions/turnstile.ts';

// What every answer carries. The API serves JSON and PDFs, never a page:
// nothing may load from it, frame it or sniff its type.
const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cross-origin-resource-policy': 'same-site',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
} as const;

const isPdfPath = (url: string): boolean => url.startsWith('/menu/files/');

/**
 * The edge of every request: credentialed CORS for the known sites (menu
 * PDFs answer their own, public one) and the security headers.
 */
export const edge = <E, R>(
  app: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>
): Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  E,
  R | HttpServerRequest.HttpServerRequest
> =>
  Effect.gen(function* edge() {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const { origin } = request.headers;
    const pdf = isPdfPath(request.url);

    const cors: Record<string, string> =
      pdf || origin === undefined
        ? {}
        : {
            'access-control-allow-credentials': 'true',
            'access-control-allow-origin': origin,
            vary: 'Origin',
          };

    const finish = (response: HttpServerResponse.HttpServerResponse) =>
      HttpServerResponse.setHeaders(response, { ...SECURITY_HEADERS, ...cors });

    if (!pdf && origin !== undefined && !allowedOrigins.has(origin)) {
      return HttpServerResponse.setHeaders(
        json({ status: 403, title: 'Origin not allowed' }, 403),
        SECURITY_HEADERS
      );
    }

    if (!pdf && request.method === 'OPTIONS' && origin !== undefined) {
      return finish(
        HttpServerResponse.empty({
          headers: {
            'access-control-allow-headers':
              request.headers['access-control-request-headers'] ?? 'content-type',
            'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE',
            'access-control-max-age': '600',
          },
          status: 204,
        })
      );
    }

    const response = yield* app;

    return finish(response);
  });

/** The edge, around every route and every unknown path. */
export const EdgeLive = HttpRouter.middleware(edge, { global: true });

/** The use cases, on a migrated database. */
export const ServicesLive = Layer.mergeAll(
  AuthLive,
  BookingsLive,
  MessagesLive,
  MenusLive,
  AnnouncementsLive,
  BlockedDatesLive,
  GiftCardsLive
).pipe(
  Layer.provideMerge(Layer.mergeAll(MailerLive, StorageLive)),
  Layer.provideMerge(MigrationsLive),
  Layer.provideMerge(DatabaseLive)
);

/** The routes with their services, without an HTTP server: for tests. */
export const AppLive = Layer.mergeAll(RoutesLive, EdgeLive).pipe(
  Layer.provide(ServicesLive),
  Layer.provide(SubmissionLimit.layer()),
  Layer.provide(TurnstileLive)
);

/**
 * Server-level socket and body caps on the 512 MiB Hetzner container:
 * - `idleTimeout: 60` (seconds) exceeds the 35s max upload budget while
 *   reclaiming stalled keep-alive/slow-read sockets (`BunHttpServer` defaults
 *   to `0`, which disables idle timeouts completely).
 * - `maxRequestBodySize: 12 MiB` allows 10 MiB PDF uploads plus multipart
 *   framing while preventing chunked requests without `Content-Length` from
 *   buffering up to Bun's 128 MiB default.
 */
export const SERVER_IDLE_TIMEOUT_SECONDS = 60;
export const SERVER_MAX_REQUEST_BODY_BYTES = 12 * 1024 * 1024;

const HttpServerLive = Layer.unwrap(
  Effect.gen(function* HttpServerLive() {
    const port = yield* Config.Port('PORT').pipe(Config.withDefault(4000));

    return BunHttpServer.layer({
      idleTimeout: SERVER_IDLE_TIMEOUT_SECONDS,
      maxRequestBodySize: SERVER_MAX_REQUEST_BODY_BYTES,
      port,
    });
  })
);

// Built from the bottom up: the database pool, the migrations, the use
// cases, then the HTTP server. Nothing listens before the database is up
// to date.
export const ServerLive = HttpRouter.serve(AppLive).pipe(Layer.provide(HttpServerLive));
