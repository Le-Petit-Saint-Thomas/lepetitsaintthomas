import { Effect, Layer } from 'effect';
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
import { allowedOriginsFor, production } from '#shared/settings.ts';
import { StorageLive } from '#storage/storage.ts';
import { SubmissionLimit } from '#submissions/limit.ts';
import { TurnstileLive } from '#submissions/turnstile.ts';

// What every answer carries. The API serves JSON and PDFs, never a page:
// nothing may load from it, frame it or sniff its type.
export const SECURITY_HEADERS = {
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cross-origin-resource-policy': 'same-site',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
} as const;

/**
 * 12 MiB request body cap: allows 10 MiB PDF uploads plus multipart framing
 * while preventing oversized requests from exhausting Worker memory.
 */
export const SERVER_MAX_REQUEST_BODY_BYTES = 12 * 1024 * 1024;

const isPdfPath = (url: string): boolean => url.startsWith('/menu/files/');

const corsHeadersFor = (pdf: boolean, origin: string | undefined) => {
  if (pdf) {
    return {};
  }

  if (origin === undefined) {
    return { vary: 'Origin' };
  }

  return {
    'access-control-allow-credentials': 'true',
    'access-control-allow-origin': origin,
    vary: 'Origin',
  };
};

/**
 * The edge of every request: credentialed CORS for the known sites (menu
 * PDFs answer their own, public one) and the security headers.
 */
export const makeEdge =
  (origins: ReadonlySet<string>) =>
  <E, R>(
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
      const cors = corsHeadersFor(pdf, origin);

      const finish = (response: HttpServerResponse.HttpServerResponse) =>
        HttpServerResponse.setHeaders(response, { ...SECURITY_HEADERS, ...cors });

      if (!pdf && origin !== undefined && !origins.has(origin)) {
        return HttpServerResponse.setHeaders(
          json({ status: 403, title: 'Origin not allowed' }, 403),
          { ...SECURITY_HEADERS, vary: 'Origin' }
        );
      }

      if (!pdf && request.method === 'OPTIONS' && origin !== undefined) {
        const requestedHeaders = request.headers['access-control-request-headers']?.trim();

        return finish(
          HttpServerResponse.empty({
            headers: {
              'access-control-allow-headers':
                requestedHeaders !== undefined && requestedHeaders !== ''
                  ? requestedHeaders
                  : 'content-type',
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

/** Default edge middleware using the full development+production origin set. */
export const edge = makeEdge(allowedOriginsFor(false));

/** The edge, around every route and every unknown path. */
export const EdgeLive = Layer.unwrap(
  Effect.gen(function* EdgeLive() {
    const isProduction = yield* production;

    return HttpRouter.middleware(makeEdge(allowedOriginsFor(isProduction)), { global: true });
  })
);

/** The use cases, backed by D1, R2, Gmail REST API, and Better Auth. */
export const ServicesLive = Layer.mergeAll(
  AuthLive,
  BookingsLive,
  MessagesLive,
  MenusLive,
  AnnouncementsLive,
  BlockedDatesLive,
  GiftCardsLive,
  SubmissionLimit.d1Layer()
).pipe(
  Layer.provideMerge(Layer.mergeAll(MailerLive, StorageLive)),
  Layer.provideMerge(DatabaseLive)
);

/** The routes with their services, ready for Cloudflare Workers or local Bun. */
export const AppLive = Layer.mergeAll(RoutesLive, EdgeLive).pipe(
  Layer.provide(ServicesLive),
  Layer.provide(TurnstileLive)
);
