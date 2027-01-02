import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/client';
import * as Context from 'effect/Context';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import {
  FetchHttpClient,
  HttpBody,
  HttpClient,
  HttpClientRequest,
} from 'effect/http';
import * as Layer from 'effect/Layer';
import * as Schema from 'effect/Schema';

import {
  AnnouncementSchema,
  BlockedDatesResponseSchema,
  BookingListResponseSchema,
  GiftCardAnalyticsResponseSchema,
  MenuListSchema,
  MenuSchema,
} from '../domain/models.ts';
import type {
  AdminUser,
  Announcement,
  BlockedDatesResponse,
  BookingListResponse,
  GiftCardAnalyticsParams,
  GiftCardAnalyticsResponse,
  Menu,
  MenuType,
} from '../domain/models.ts';

export class AdminApiError extends Schema.TaggedError<
  AdminApiError,
  { readonly brand: unique symbol }
>()('AdminApiError', {
  message: Schema.String,
  status: Schema.optional(Schema.Finite),
}) {}

export interface BlockDatesPayload {
  readonly date?: string;
  readonly from?: string;
  readonly reason?: string;
  readonly to?: string;
}

export interface AdminBackendService {
  readonly blockDates: (
    input: BlockDatesPayload
  ) => Effect.Effect<{ readonly count: number }, AdminApiError>;
  readonly deleteMenu: (type: MenuType) => Effect.Effect<void, AdminApiError>;
  readonly exportBookingEmailsCsv: Effect.Effect<void, AdminApiError>;
  readonly fetchAnnouncement: Effect.Effect<Announcement, AdminApiError>;
  readonly fetchBlockedDates: (
    from?: string,
    to?: string
  ) => Effect.Effect<BlockedDatesResponse, AdminApiError>;
  readonly fetchBookings: (
    pageNumber: number,
    pageSize: number
  ) => Effect.Effect<BookingListResponse, AdminApiError>;
  readonly fetchGiftCardAnalytics: (
    params: GiftCardAnalyticsParams
  ) => Effect.Effect<GiftCardAnalyticsResponse, AdminApiError>;
  readonly fetchMenus: Effect.Effect<readonly Menu[], AdminApiError>;
  readonly getSession: Effect.Effect<AdminUser | null, AdminApiError>;
  readonly loginWithGoogle: Effect.Effect<void, AdminApiError>;
  readonly loginWithPasskey: Effect.Effect<boolean, AdminApiError>;
  readonly logout: Effect.Effect<void, AdminApiError>;
  readonly registerPasskey: Effect.Effect<boolean, AdminApiError>;
  readonly toggleAnnouncement: Effect.Effect<Announcement, AdminApiError>;
  readonly toggleMenuActive: (
    type: MenuType
  ) => Effect.Effect<Menu, AdminApiError>;
  readonly unblockDates: (
    dates: readonly string[]
  ) => Effect.Effect<void, AdminApiError>;
  readonly updateAnnouncement: (
    title: string,
    content: string,
    isActive: boolean
  ) => Effect.Effect<Announcement, AdminApiError>;
  readonly uploadMenuPdf: (
    type: MenuType,
    file: File,
    isActive: boolean
  ) => Effect.Effect<Menu, AdminApiError>;
}

export class AdminBackend extends Context.Service<
  AdminBackend,
  AdminBackendService
>()('lpst-admin/AdminBackend') {}

const DEFAULT_API_URL = 'https://api.lepetitsaintthomas.com';
const DEFAULT_ADMIN_REQUEST_TIMEOUT = Duration.seconds(15);
const UPLOAD_ADMIN_REQUEST_TIMEOUT = Duration.seconds(35);

const stripTrailingSlash = (url: string): string =>
  url.endsWith('/') ? url.slice(0, -1) : url;

const resolveBrowserApiUrl = (): string => {
  const fromVite = import.meta.env?.['VITE_API_URL'];

  if (fromVite !== undefined && fromVite.trim().length > 0) {
    return stripTrailingSlash(fromVite.trim());
  }

  return DEFAULT_API_URL;
};

const ApiErrorIssueSchema = Schema.Struct({
  message: Schema.optional(Schema.String),
});

const ApiErrorBodySchema = Schema.Struct({
  error: Schema.optional(Schema.String),
  errors: Schema.optional(Schema.Array(ApiErrorIssueSchema)),
  message: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
});

const BlockDatesResultSchema = Schema.Struct({
  blocked: Schema.optional(Schema.Finite),
  dates: Schema.optional(Schema.Array(Schema.Unknown)),
});

const extractApiErrorMessage = (
  bodyText: string,
  fallback: string
): Effect.Effect<string> =>
  Schema.decodeEffect(Schema.fromJsonString(ApiErrorBodySchema))(bodyText).pipe(
    Effect.map((parsed) => {
      const firstIssue = parsed.errors?.[0]?.message;

      if (firstIssue !== undefined && firstIssue.trim().length > 0) {
        return firstIssue;
      }

      return parsed.error ?? parsed.title ?? parsed.message ?? fallback;
    }),
    Effect.orElseSucceed(() => fallback)
  );

const mapBetterAuthUser = (user: {
  readonly email: string;
  readonly id: string;
  readonly image?: string | null;
  readonly name: string;
}): AdminUser => {
  const [firstName = '', ...rest] = user.name.split(' ');

  return {
    displayName: user.name,
    email: user.email,
    firstName,
    id: user.id,
    lastName: rest.join(' '),
    picture: user.image ?? null,
  };
};

const withCredentials = (
  request: HttpClientRequest.HttpClientRequest
): HttpClientRequest.HttpClientRequest =>
  request.pipe(HttpClientRequest.setHeader('accept', 'application/json'));

const credentialedFetchLayer = FetchHttpClient.layer.pipe(
  Layer.provide(
    Layer.succeed(FetchHttpClient.RequestInit, {
      credentials: 'include',
    })
  )
);

const resolveOAuthCallbackPath = (): string => {
  if (globalThis.window === undefined) {
    return '/';
  }

  const { pathname } = globalThis.window.location;

  if (
    pathname.startsWith('/') &&
    !pathname.startsWith('//') &&
    pathname.length > 0
  ) {
    return pathname;
  }

  return '/';
};

const triggerCsvDownload = (csvBlob: Blob): void => {
  if (globalThis.document === undefined || globalThis.URL === undefined) {
    return;
  }

  const url = globalThis.URL.createObjectURL(csvBlob);
  const anchor = globalThis.document.createElement('a');
  anchor.href = url;
  anchor.download = 'booking-emails.csv';
  globalThis.document.body.append(anchor);
  anchor.click();
  anchor.remove();
  globalThis.URL.revokeObjectURL(url);
};

export type AuthFetch = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>;

export interface AdminBackendOptions {
  readonly authFetch?: AuthFetch;
  readonly requestTimeout?: Duration.Input;
  readonly uploadTimeout?: Duration.Input;
}

const SESSION_ERROR_MESSAGE = 'Erreur lors de la vérification de session';
const GOOGLE_LOGIN_ERROR_MESSAGE = 'Erreur lors de la connexion Google';
const PASSKEY_LOGIN_ERROR_MESSAGE =
  "Erreur lors de la connexion par clé d'accès";
const LOGOUT_ERROR_MESSAGE = 'Erreur lors de la déconnexion';
const REGISTER_PASSKEY_ERROR_MESSAGE =
  "Erreur lors de l'enregistrement de la clé d'accès";

const resolveAuthResultError = (
  error: { readonly message?: string; readonly status?: number },
  fallback: string
): AdminApiError =>
  new AdminApiError({
    message:
      error.status !== undefined &&
      error.status > 0 &&
      error.message !== undefined &&
      error.message.trim().length > 0
        ? error.message
        : fallback,
    status: error.status,
  });

export const makeLiveAdminBackend = (
  apiUrl = resolveBrowserApiUrl(),
  options: AdminBackendOptions = {}
): Effect.Effect<AdminBackendService, never, HttpClient.HttpClient> =>
  Effect.gen(function* buildBackend() {
    const client = yield* HttpClient.HttpClient;
    const defaultTimeout =
      options.requestTimeout ?? DEFAULT_ADMIN_REQUEST_TIMEOUT;
    const uploadTimeout = options.uploadTimeout ?? UPLOAD_ADMIN_REQUEST_TIMEOUT;

    const authFetchOptions =
      options.authFetch === undefined
        ? { credentials: 'include' as const }
        : {
            credentials: 'include' as const,
            customFetchImpl: options.authFetch,
          };

    const authClient = createAuthClient({
      basePath: '/auth',
      baseURL: apiUrl,
      fetchOptions: authFetchOptions,
      plugins: [passkeyClient()],
    });

    const withAuthTimeout = <A>(
      effect: Effect.Effect<A, AdminApiError>,
      fallbackError: string
    ): Effect.Effect<A, AdminApiError> =>
      effect.pipe(
        Effect.timeoutOrElse({
          duration: defaultTimeout,
          orElse: () =>
            Effect.fail(
              new AdminApiError({
                message: `${fallbackError}: délai dépassé`,
                status: 504,
              })
            ),
        })
      );

    const executeChecked = (
      request: HttpClientRequest.HttpClientRequest,
      fallbackError: string,
      timeout: Duration.Input = defaultTimeout
    ) =>
      Effect.gen(function* runChecked() {
        const response = yield* client.execute(request).pipe(
          Effect.mapError(
            () =>
              new AdminApiError({
                message: fallbackError,
              })
          )
        );

        if (response.status < 200 || response.status >= 300) {
          const text = yield* response.text.pipe(
            Effect.orElseSucceed(() => '')
          );
          const message = yield* extractApiErrorMessage(text, fallbackError);

          return yield* new AdminApiError({
            message,
            status: response.status,
          });
        }

        return response;
      }).pipe(
        Effect.timeoutOrElse({
          duration: timeout,
          orElse: () =>
            Effect.fail(
              new AdminApiError({
                message: `${fallbackError}: délai dépassé`,
                status: 504,
              })
            ),
        })
      );

    const executeJson = <A, I>(
      request: HttpClientRequest.HttpClientRequest,
      schema: Schema.Codec<A, I>,
      fallbackError: string,
      timeout: Duration.Input = defaultTimeout
    ): Effect.Effect<A, AdminApiError> =>
      Effect.gen(function* runRequest() {
        const response = yield* executeChecked(
          withCredentials(request),
          fallbackError,
          timeout
        );

        const payload = yield* response.json.pipe(
          Effect.mapError(
            () =>
              new AdminApiError({
                message: fallbackError,
                status: response.status,
              })
          )
        );

        return yield* Schema.decodeUnknownEffect(schema)(payload).pipe(
          Effect.mapError(
            (cause) =>
              new AdminApiError({
                message: `${fallbackError}: ${String(cause)}`,
                status: response.status,
              })
          )
        );
      }).pipe(
        Effect.timeoutOrElse({
          duration: timeout,
          orElse: () =>
            Effect.fail(
              new AdminApiError({
                message: `${fallbackError}: délai dépassé`,
                status: 504,
              })
            ),
        })
      );

    const executeVoid = (
      request: HttpClientRequest.HttpClientRequest,
      fallbackError: string
    ): Effect.Effect<void, AdminApiError> =>
      executeChecked(withCredentials(request), fallbackError).pipe(
        Effect.asVoid
      );

    const service: AdminBackendService = {
      blockDates: (input) =>
        executeJson(
          HttpClientRequest.post(`${apiUrl}/blocked-dates`).pipe(
            HttpClientRequest.bodyJsonUnsafe(input)
          ),
          BlockDatesResultSchema,
          'Erreur lors du blocage'
        ).pipe(
          Effect.map((result) => ({
            count: result.blocked ?? result.dates?.length ?? 0,
          }))
        ),

      deleteMenu: (type) =>
        executeVoid(
          HttpClientRequest.delete(`${apiUrl}/menu/${type}`),
          'Erreur lors de la suppression'
        ),

      exportBookingEmailsCsv: Effect.gen(function* exportCsv() {
        const response = yield* executeChecked(
          HttpClientRequest.get(`${apiUrl}/booking/export/emails`),
          "Erreur lors de l'export",
          defaultTimeout
        );

        const bytes = yield* response.arrayBuffer.pipe(
          Effect.mapError(
            () => new AdminApiError({ message: "Erreur lors de l'export" })
          )
        );

        triggerCsvDownload(
          new Blob([bytes], { type: 'text/csv;charset=utf-8' })
        );
      }).pipe(
        Effect.timeoutOrElse({
          duration: defaultTimeout,
          orElse: () =>
            Effect.fail(
              new AdminApiError({
                message: "Erreur lors de l'export: délai dépassé",
                status: 504,
              })
            ),
        })
      ),

      fetchAnnouncement: executeJson(
        HttpClientRequest.get(`${apiUrl}/announcement`),
        AnnouncementSchema,
        "Erreur lors du chargement de l'annonce"
      ),

      fetchBlockedDates: (from, to) => {
        const params = new URLSearchParams();

        if (from !== undefined && from.length > 0) {
          params.set('from', from);
        }

        if (to !== undefined && to.length > 0) {
          params.set('to', to);
        }

        const qs = params.toString();
        const url = `${apiUrl}/blocked-dates${qs.length > 0 ? `?${qs}` : ''}`;

        return executeJson(
          HttpClientRequest.get(url),
          BlockedDatesResponseSchema,
          'Erreur lors du chargement des dates bloquées'
        );
      },

      fetchBookings: (pageNumber, pageSize) =>
        executeJson(
          HttpClientRequest.get(
            `${apiUrl}/booking?pageNumber=${pageNumber}&pageSize=${pageSize}`
          ),
          BookingListResponseSchema,
          'Erreur lors du chargement des réservations'
        ),

      fetchGiftCardAnalytics: (params) => {
        const search = new URLSearchParams({
          from: params.from,
          to: params.to,
        });

        if (params.compareYear !== undefined) {
          search.set('compareYear', String(params.compareYear));
        }

        return executeJson(
          HttpClientRequest.get(
            `${apiUrl}/gift-card/analytics?${search.toString()}`
          ),
          GiftCardAnalyticsResponseSchema,
          'Erreur lors du chargement des statistiques de bons cadeaux'
        );
      },

      fetchMenus: executeJson(
        HttpClientRequest.get(`${apiUrl}/menu`),
        MenuListSchema,
        'Erreur lors du chargement des menus'
      ),

      getSession: withAuthTimeout(
        Effect.tryPromise({
          catch: () => new AdminApiError({ message: SESSION_ERROR_MESSAGE }),
          try: async () => {
            const result = await authClient.getSession();

            if (result.data?.user === undefined) {
              return null;
            }

            return mapBetterAuthUser(result.data.user);
          },
        }),
        SESSION_ERROR_MESSAGE
      ),

      loginWithGoogle: withAuthTimeout(
        Effect.tryPromise({
          catch: () =>
            new AdminApiError({ message: GOOGLE_LOGIN_ERROR_MESSAGE }),
          try: async () => {
            const origin =
              globalThis.window === undefined
                ? 'https://admin.lepetitsaintthomas.com'
                : globalThis.window.location.origin;
            const callbackPath = resolveOAuthCallbackPath();

            return await authClient.signIn.social({
              callbackURL: `${origin}${callbackPath}`,
              errorCallbackURL: `${origin}/?error=auth_failed`,
              provider: 'google',
            });
          },
        }).pipe(
          Effect.flatMap((result) =>
            result?.error !== undefined && result.error !== null
              ? Effect.fail(
                  resolveAuthResultError(
                    result.error,
                    GOOGLE_LOGIN_ERROR_MESSAGE
                  )
                )
              : Effect.void
          )
        ),
        GOOGLE_LOGIN_ERROR_MESSAGE
      ),

      loginWithPasskey: Effect.tryPromise({
        catch: () =>
          new AdminApiError({ message: PASSKEY_LOGIN_ERROR_MESSAGE }),
        try: async () => {
          const result = await authClient.signIn.passkey();

          return result.error === null || result.error === undefined;
        },
      }),

      logout: withAuthTimeout(
        Effect.tryPromise({
          catch: () => new AdminApiError({ message: LOGOUT_ERROR_MESSAGE }),
          try: async () => await authClient.signOut(),
        }).pipe(
          Effect.flatMap((result) =>
            result?.error !== undefined && result.error !== null
              ? Effect.fail(
                  resolveAuthResultError(result.error, LOGOUT_ERROR_MESSAGE)
                )
              : Effect.void
          )
        ),
        LOGOUT_ERROR_MESSAGE
      ),

      registerPasskey: Effect.tryPromise({
        catch: () =>
          new AdminApiError({ message: REGISTER_PASSKEY_ERROR_MESSAGE }),
        try: async () => {
          const result = await authClient.passkey.addPasskey({});

          return result.error === null || result.error === undefined;
        },
      }),

      toggleAnnouncement: executeJson(
        HttpClientRequest.patch(`${apiUrl}/announcement/toggle`),
        AnnouncementSchema,
        'Erreur lors de la mise à jour'
      ),

      toggleMenuActive: (type) =>
        executeJson(
          HttpClientRequest.patch(`${apiUrl}/menu/${type}/toggle`),
          MenuSchema,
          'Erreur lors de la mise à jour'
        ),

      unblockDates: (dates) =>
        Effect.forEach(
          dates,
          (iso) =>
            executeVoid(
              HttpClientRequest.delete(`${apiUrl}/blocked-dates/${iso}`),
              'Erreur lors du déblocage'
            ),
          { concurrency: 4 }
        ).pipe(Effect.asVoid),

      updateAnnouncement: (title, content, isActive) =>
        executeJson(
          HttpClientRequest.put(`${apiUrl}/announcement`).pipe(
            HttpClientRequest.bodyJsonUnsafe({ content, isActive, title })
          ),
          AnnouncementSchema,
          'Erreur lors de la mise à jour'
        ),

      uploadMenuPdf: (type, file, isActive) => {
        const formData = new FormData();
        formData.append('pdf', file);
        formData.append('isActive', String(isActive));

        return executeJson(
          HttpClientRequest.put(`${apiUrl}/menu/${type}`).pipe(
            HttpClientRequest.setBody(HttpBody.formData(formData))
          ),
          MenuSchema,
          'Erreur lors du téléchargement',
          uploadTimeout
        );
      },
    };

    return service;
  });

export const AdminBackendLive: Layer.Layer<AdminBackend> = Layer.effect(
  AdminBackend,
  makeLiveAdminBackend()
).pipe(Layer.provide(credentialedFetchLayer));
