import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import {
  decodeSearchParams,
  jsonResponse,
  upstreamGetJson,
} from 'lpst-web-server';

export const PublicMenuTypeSchema = Schema.Literals([
  'takeaway',
  'menu',
  'valentine_day',
  'christmas',
  'new_year_eve',
]);

export type PublicMenuType = typeof PublicMenuTypeSchema.Type;

export const PublicMenuSchema = Schema.Struct({
  createdAt: Schema.NullOr(Schema.String),
  id: Schema.NullOr(Schema.String),
  isActive: Schema.Boolean,
  name: Schema.String,
  pdfUrl: Schema.NullOr(Schema.String),
  type: PublicMenuTypeSchema,
  updatedAt: Schema.NullOr(Schema.String),
});

export type PublicMenu = typeof PublicMenuSchema.Type;

export const PublicMenuListSchema = Schema.Array(PublicMenuSchema);

export const PublicAnnouncementSchema = Schema.Struct({
  active: Schema.Boolean,
  content: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
});

export const BlockedDateSchema = Schema.Struct({
  date: Schema.String,
  reason: Schema.NullOr(Schema.String),
});

export const BlockedDatesResponseSchema = Schema.Struct({
  blockedDates: Schema.Array(BlockedDateSchema),
});

const MenuQuerySchema = Schema.Struct({
  type: Schema.optional(PublicMenuTypeSchema),
});

const BlockedDatesQuerySchema = Schema.Struct({
  from: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)))
  ),
  to: Schema.optional(
    Schema.String.pipe(Schema.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)))
  ),
});

const PUBLIC_API_CACHE_CONTROL =
  'public, max-age=60, s-maxage=60, stale-while-revalidate=300';

export const fetchPublicMenus = (request: Request) =>
  Effect.gen(function* getMenus() {
    const query = yield* decodeSearchParams(
      new URL(request.url),
      MenuQuerySchema
    );

    if (query.type !== undefined) {
      const menu = yield* upstreamGetJson({
        path: `/menu/public/${query.type}`,
        responseSchema: PublicMenuSchema,
      });

      return jsonResponse(menu, 200, {
        'cache-control': PUBLIC_API_CACHE_CONTROL,
      });
    }

    const menus = yield* upstreamGetJson({
      path: '/menu/public',
      responseSchema: PublicMenuListSchema,
    });

    return jsonResponse(menus, 200, {
      'cache-control': PUBLIC_API_CACHE_CONTROL,
    });
  });

export const fetchPublicAnnouncement = Effect.gen(function* getAnnouncement() {
  const announcement = yield* upstreamGetJson({
    path: '/announcement/public',
    responseSchema: PublicAnnouncementSchema,
  });

  return jsonResponse(announcement, 200, {
    'cache-control': PUBLIC_API_CACHE_CONTROL,
  });
});

export const fetchPublicBlockedDates = (request: Request) =>
  Effect.gen(function* getBlockedDates() {
    const query = yield* decodeSearchParams(
      new URL(request.url),
      BlockedDatesQuerySchema
    );

    const data = yield* upstreamGetJson({
      path: '/blocked-dates',
      query: {
        from: query.from,
        to: query.to,
      },
      responseSchema: BlockedDatesResponseSchema,
    });

    return jsonResponse(data, 200, {
      'cache-control': PUBLIC_API_CACHE_CONTROL,
    });
  });
