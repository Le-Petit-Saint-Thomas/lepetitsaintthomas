import * as Clock from 'effect/Clock';
import * as Deferred from 'effect/Deferred';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import * as Layer from 'effect/Layer';
import * as Schema from 'effect/Schema';
import { Command } from 'effect/ui';

import { AdminBackend } from '../api/AdminBackend.ts';
import type { AdminApiError } from '../api/AdminBackend.ts';
import {
  AdminUserSchema,
  AnnouncementSchema,
  BlockedDateSchema,
  BookingListResponseSchema,
  epochMillisToIsoDay,
  GiftCardAnalyticsResponseSchema,
  MenuSchema,
  MenuTypeSchema,
} from '../domain/models.ts';
import type { Announcement } from '../domain/models.ts';

const SessionResultSchema = Schema.Struct({
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  todayIso: Schema.String,
  user: Schema.NullOr(AdminUserSchema),
});

const SimpleOutcomeSchema = Schema.Struct({
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const PasskeySignInResultSchema = Schema.Struct({
  ok: Schema.Boolean,
  user: Schema.NullOr(AdminUserSchema),
});

const OkResultSchema = Schema.Struct({
  ok: Schema.Boolean,
});

const MenusResultSchema = Schema.Struct({
  error: Schema.NullOr(Schema.String),
  menus: Schema.Array(MenuSchema),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const MenuMutationResultSchema = Schema.Struct({
  error: Schema.NullOr(Schema.String),
  menus: Schema.NullOr(Schema.Array(MenuSchema)),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
  updatedMenu: Schema.NullOr(MenuSchema),
});

const MenuUploadResultSchema = Schema.Struct({
  cancelled: Schema.Boolean,
  error: Schema.NullOr(Schema.String),
  menus: Schema.NullOr(Schema.Array(MenuSchema)),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
  updatedMenu: Schema.NullOr(MenuSchema),
});

const AnnouncementResultSchema = Schema.Struct({
  announcement: Schema.NullOr(AnnouncementSchema),
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const BookingsResultSchema = Schema.Struct({
  data: Schema.NullOr(BookingListResponseSchema),
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const BlockedDatesResultSchema = Schema.Struct({
  blockedDates: Schema.Array(BlockedDateSchema),
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const GiftCardAnalyticsResultSchema = Schema.Struct({
  data: Schema.NullOr(GiftCardAnalyticsResponseSchema),
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const BlockSingleResultSchema = Schema.Struct({
  blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const BlockRangeResultSchema = Schema.Struct({
  blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
  count: Schema.Finite,
  error: Schema.NullOr(Schema.String),
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const UnblockResultSchema = Schema.Struct({
  blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
  error: Schema.NullOr(Schema.String),
  isPeriod: Schema.Boolean,
  ok: Schema.Boolean,
  unauthorized: Schema.Boolean,
});

const isUnauthorized = (error: AdminApiError): boolean => error.status === 401;

const nonEmpty = (value: string): string | undefined =>
  value.length > 0 ? value : undefined;

const hasValidBlockedFilter = (from: string, to: string): boolean =>
  from.length === 0 || to.length === 0 || from <= to;

const toSimpleOutcome = (
  effect: Effect.Effect<void, AdminApiError>
): Effect.Effect<{
  readonly error: string | null;
  readonly ok: boolean;
  readonly unauthorized: boolean;
}> =>
  Effect.match(effect, {
    onFailure: (error) => ({
      error: error.message,
      ok: false,
      unauthorized: isUnauthorized(error),
    }),
    onSuccess: () => ({ error: null, ok: true, unauthorized: false }),
  });

const toAnnouncementOutcome = (
  effect: Effect.Effect<Announcement, AdminApiError>
): Effect.Effect<{
  readonly announcement: Announcement | null;
  readonly error: string | null;
  readonly ok: boolean;
  readonly unauthorized: boolean;
}> =>
  Effect.match(effect, {
    onFailure: (error) => ({
      announcement: null,
      error: error.message,
      ok: false,
      unauthorized: isUnauthorized(error),
    }),
    onSuccess: (announcement) => ({
      announcement,
      error: null,
      ok: true,
      unauthorized: false,
    }),
  });

export class LoadSessionCommand extends Command.Service<LoadSessionCommand>()(
  'lpst-admin/LoadSession',
  {
    args: {},
    success: SessionResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () =>
        Effect.gen(function* run() {
          const nowMillis = yield* Clock.currentTimeMillis;
          const todayIso = epochMillisToIsoDay(nowMillis);

          const result = yield* Effect.match(backend.getSession, {
            onFailure: (error) => ({
              error: error.message,
              ok: false,
              user: null,
            }),
            onSuccess: (found) => ({
              error: null,
              ok: true,
              user: found,
            }),
          });

          return { ...result, todayIso };
        });
    })
  );
}

export class SignInWithGoogleCommand extends Command.Service<SignInWithGoogleCommand>()(
  'lpst-admin/SignInWithGoogle',
  {
    args: {},
    success: SimpleOutcomeSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () => toSimpleOutcome(backend.loginWithGoogle);
    })
  );
}

export class SignInWithPasskeyCommand extends Command.Service<SignInWithPasskeyCommand>()(
  'lpst-admin/SignInWithPasskey',
  {
    args: {},
    success: PasskeySignInResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () =>
        Effect.gen(function* run() {
          const ok = yield* backend.loginWithPasskey.pipe(
            Effect.orElseSucceed(() => false)
          );

          if (!ok) {
            return { ok: false, user: null };
          }

          const user = yield* backend.getSession.pipe(
            Effect.orElseSucceed(() => null)
          );

          return { ok: user !== null, user };
        });
    })
  );
}

export class RegisterPasskeyCommand extends Command.Service<RegisterPasskeyCommand>()(
  'lpst-admin/RegisterPasskey',
  {
    args: {},
    success: OkResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () =>
        backend.registerPasskey.pipe(
          Effect.map((ok) => ({ ok })),
          Effect.orElseSucceed(() => ({ ok: false }))
        );
    })
  );
}

export class SignOutCommand extends Command.Service<SignOutCommand>()(
  'lpst-admin/SignOut',
  {
    args: {},
    success: SimpleOutcomeSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () => toSimpleOutcome(backend.logout);
    })
  );
}

export class LoadMenusCommand extends Command.Service<LoadMenusCommand>()(
  'lpst-admin/LoadMenus',
  {
    args: {},
    success: MenusResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () =>
        Effect.match(backend.fetchMenus, {
          onFailure: (error) => ({
            error: error.message,
            menus: [],
            ok: false,
            unauthorized: isUnauthorized(error),
          }),
          onSuccess: (menus) => ({
            error: null,
            menus: [...menus],
            ok: true,
            unauthorized: false,
          }),
        });
    })
  );
}

export class ToggleMenuCommand extends Command.Service<ToggleMenuCommand>()(
  'lpst-admin/ToggleMenu',
  {
    args: { type: MenuTypeSchema },
    success: MenuMutationResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ type }) =>
        Effect.matchEffect(backend.toggleMenuActive(type), {
          onFailure: (error) =>
            Effect.succeed({
              error: error.message,
              menus: null,
              ok: false,
              unauthorized: isUnauthorized(error),
              updatedMenu: null,
            }),
          onSuccess: (updatedMenu) =>
            backend.fetchMenus.pipe(
              Effect.map((menus) => [...menus]),
              Effect.orElseSucceed(() => null),
              Effect.map((menus) => ({
                error: null,
                menus,
                ok: true,
                unauthorized: false,
                updatedMenu,
              }))
            ),
        });
    })
  );
}

export class DeleteMenuCommand extends Command.Service<DeleteMenuCommand>()(
  'lpst-admin/DeleteMenu',
  {
    args: { type: MenuTypeSchema },
    success: MenuMutationResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ type }) =>
        Effect.matchEffect(backend.deleteMenu(type), {
          onFailure: (error) =>
            Effect.succeed({
              error: error.message,
              menus: null,
              ok: false,
              unauthorized: isUnauthorized(error),
              updatedMenu: null,
            }),
          onSuccess: () =>
            backend.fetchMenus.pipe(
              Effect.map((menus) => [...menus]),
              Effect.orElseSucceed(() => null),
              Effect.map((menus) => ({
                error: null,
                menus,
                ok: true,
                unauthorized: false,
                updatedMenu: null,
              }))
            ),
        });
    })
  );
}

const pickPdfFromBrowser = (): Effect.Effect<File | null> => {
  if (globalThis.document === undefined) {
    return Effect.succeed(null);
  }

  return Effect.scoped(
    Effect.gen(function* pickPdf() {
      const choice = yield* Deferred.make<File | null>();
      const focused = yield* Deferred.make<void>();

      const handleCancel = () => {
        Deferred.doneUnsafe(choice, Exit.succeed(null));
      };

      const handleWindowFocus = () => {
        Deferred.doneUnsafe(focused, Exit.void);
      };

      const input = yield* Effect.acquireRelease(
        Effect.sync(() => {
          const element = globalThis.document.createElement('input');
          element.type = 'file';
          element.accept = 'application/pdf,.pdf';
          element.style.display = 'none';

          const handleChange = () => {
            Deferred.doneUnsafe(
              choice,
              Exit.succeed(element.files?.[0] ?? null)
            );
          };

          element.addEventListener('change', handleChange, { once: true });
          element.addEventListener('cancel', handleCancel, { once: true });

          if (globalThis.window !== undefined) {
            globalThis.window.addEventListener('focus', handleWindowFocus, {
              once: true,
            });
          }

          globalThis.document.body.append(element);

          return {
            cleanup: () => {
              element.removeEventListener('change', handleChange);
              element.removeEventListener('cancel', handleCancel);

              if (globalThis.window !== undefined) {
                globalThis.window.removeEventListener(
                  'focus',
                  handleWindowFocus
                );
              }

              element.remove();
            },
            element,
          };
        }),
        ({ cleanup }) => Effect.sync(cleanup)
      );

      yield* Effect.sync(() => {
        input.element.click();
      });

      // Safari and older WebKit builds do not always dispatch `cancel` on
      // `<input type="file">`; wait briefly after focus returns so `change`
      // wins when a file was selected, otherwise resolve with `null`.
      const focusFallback = Deferred.await(focused).pipe(
        Effect.andThen(Effect.sleep('500 millis')),
        Effect.andThen(Effect.sync(() => input.element.files?.[0] ?? null))
      );

      return yield* Effect.raceFirst(Deferred.await(choice), focusFallback);
    })
  );
};

const PDF_MAGIC_PREFIX = [0x25, 0x50, 0x44, 0x46, 0x2d] as const;

const MAX_MENU_PDF_BYTES = 10 * 1024 * 1024;

const hasPdfSignature = (file: File): Effect.Effect<boolean> =>
  Effect.tryPromise({
    catch: () => false,
    try: async () => {
      const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());

      return (
        header.length === PDF_MAGIC_PREFIX.length &&
        PDF_MAGIC_PREFIX.every((byte, idx) => header[idx] === byte)
      );
    },
  }).pipe(Effect.orElseSucceed(() => false));

export const validateAndNormalizeMenuPdf = (
  file: File
): Effect.Effect<
  | { readonly error: null; readonly file: File }
  | { readonly error: string; readonly file: null }
> =>
  Effect.gen(function* validatePdf() {
    if (file.size === 0) {
      return {
        error: 'Le fichier PDF est vide',
        file: null,
      };
    }

    if (file.size > MAX_MENU_PDF_BYTES) {
      return {
        error: 'Le fichier ne doit pas dépasser 10 Mo',
        file: null,
      };
    }

    if (file.type === 'application/pdf') {
      return { error: null, file };
    }

    const fallbackMime =
      file.type === '' ||
      file.type === 'application/x-pdf' ||
      file.type === 'application/octet-stream';

    if (fallbackMime && file.name.toLowerCase().endsWith('.pdf')) {
      const validHeader = yield* hasPdfSignature(file);

      if (validHeader) {
        return {
          error: null,
          file: new File([file], file.name, {
            lastModified: file.lastModified,
            type: 'application/pdf',
          }),
        };
      }
    }

    return {
      error: 'Seuls les fichiers PDF sont acceptés',
      file: null,
    };
  });

export class PickAndUploadMenuPdfCommand extends Command.Service<PickAndUploadMenuPdfCommand>()(
  'lpst-admin/PickAndUploadMenuPdf',
  {
    args: {
      isActive: Schema.Boolean,
      type: MenuTypeSchema,
    },
    success: MenuUploadResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ isActive, type }) =>
        Effect.gen(function* run() {
          const pickedFile = yield* pickPdfFromBrowser();

          if (pickedFile === null) {
            return {
              cancelled: true,
              error: null,
              menus: null,
              ok: true,
              unauthorized: false,
              updatedMenu: null,
            };
          }

          const validated = yield* validateAndNormalizeMenuPdf(pickedFile);

          if (validated.file === null) {
            return {
              cancelled: false,
              error: validated.error,
              menus: null,
              ok: false,
              unauthorized: false,
              updatedMenu: null,
            };
          }

          const normalizedFile = validated.file;

          const outcome = yield* Effect.matchEffect(
            backend.uploadMenuPdf(type, normalizedFile, isActive),
            {
              onFailure: (error) =>
                Effect.succeed({
                  error: error.message,
                  menus: null,
                  ok: false,
                  unauthorized: isUnauthorized(error),
                  updatedMenu: null,
                }),
              onSuccess: (updatedMenu) =>
                backend.fetchMenus.pipe(
                  Effect.map((menus) => [...menus]),
                  Effect.orElseSucceed(() => null),
                  Effect.map((menus) => ({
                    error: null,
                    menus,
                    ok: true,
                    unauthorized: false,
                    updatedMenu,
                  }))
                ),
            }
          );

          return { ...outcome, cancelled: false };
        });
    })
  );
}

export class LoadAnnouncementCommand extends Command.Service<LoadAnnouncementCommand>()(
  'lpst-admin/LoadAnnouncement',
  {
    args: {},
    success: AnnouncementResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () => toAnnouncementOutcome(backend.fetchAnnouncement);
    })
  );
}

export class SaveAnnouncementCommand extends Command.Service<SaveAnnouncementCommand>()(
  'lpst-admin/SaveAnnouncement',
  {
    args: {
      content: Schema.String,
      isActive: Schema.Boolean,
      title: Schema.String,
    },
    success: AnnouncementResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ content, isActive, title }) =>
        toAnnouncementOutcome(
          backend.updateAnnouncement(title, content, isActive)
        );
    })
  );
}

export class ToggleAnnouncementCommand extends Command.Service<ToggleAnnouncementCommand>()(
  'lpst-admin/ToggleAnnouncement',
  {
    args: {},
    success: AnnouncementResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () => toAnnouncementOutcome(backend.toggleAnnouncement);
    })
  );
}

export class LoadBookingsCommand extends Command.Service<LoadBookingsCommand>()(
  'lpst-admin/LoadBookings',
  {
    args: {
      pageNumber: Schema.Finite,
      pageSize: Schema.Finite,
    },
    success: BookingsResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ pageNumber, pageSize }) =>
        Effect.match(backend.fetchBookings(pageNumber, pageSize), {
          onFailure: (error) => ({
            data: null,
            error: error.message,
            ok: false,
            unauthorized: isUnauthorized(error),
          }),
          onSuccess: (data) => ({
            data,
            error: null,
            ok: true,
            unauthorized: false,
          }),
        });
    })
  );
}

export class ExportBookingsCsvCommand extends Command.Service<ExportBookingsCsvCommand>()(
  'lpst-admin/ExportBookingsCsv',
  {
    args: {},
    success: SimpleOutcomeSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return () => toSimpleOutcome(backend.exportBookingEmailsCsv);
    })
  );
}

export class LoadBlockedDatesCommand extends Command.Service<LoadBlockedDatesCommand>()(
  'lpst-admin/LoadBlockedDates',
  {
    args: {
      from: Schema.String,
      to: Schema.String,
    },
    success: BlockedDatesResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ from, to }) =>
        Effect.match(backend.fetchBlockedDates(nonEmpty(from), nonEmpty(to)), {
          onFailure: (error) => ({
            blockedDates: [],
            error: error.message,
            ok: false,
            unauthorized: isUnauthorized(error),
          }),
          onSuccess: (data) => ({
            blockedDates: [...data.blockedDates],
            error: null,
            ok: true,
            unauthorized: false,
          }),
        });
    })
  );
}

export class BlockSingleDateCommand extends Command.Service<BlockSingleDateCommand>()(
  'lpst-admin/BlockSingleDate',
  {
    args: {
      date: Schema.String,
      filterFrom: Schema.String,
      filterTo: Schema.String,
      reason: Schema.String,
    },
    success: BlockSingleResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ date, filterFrom, filterTo, reason }) =>
        Effect.matchEffect(
          backend.blockDates({ date, reason: nonEmpty(reason.trim()) }),
          {
            onFailure: (error) =>
              Effect.succeed({
                blockedDates: null,
                error: error.message,
                ok: false,
                unauthorized: isUnauthorized(error),
              }),
            onSuccess: () =>
              hasValidBlockedFilter(filterFrom, filterTo)
                ? backend
                    .fetchBlockedDates(nonEmpty(filterFrom), nonEmpty(filterTo))
                    .pipe(
                      Effect.map((data) => [...data.blockedDates]),
                      Effect.orElseSucceed(() => null),
                      Effect.map((blockedDates) => ({
                        blockedDates,
                        error: null,
                        ok: true,
                        unauthorized: false,
                      }))
                    )
                : Effect.succeed({
                    blockedDates: null,
                    error: null,
                    ok: true,
                    unauthorized: false,
                  }),
          }
        );
    })
  );
}

export class BlockDateRangeCommand extends Command.Service<BlockDateRangeCommand>()(
  'lpst-admin/BlockDateRange',
  {
    args: {
      filterFrom: Schema.String,
      filterTo: Schema.String,
      from: Schema.String,
      reason: Schema.String,
      to: Schema.String,
    },
    success: BlockRangeResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ filterFrom, filterTo, from, reason, to }) =>
        Effect.matchEffect(
          backend.blockDates({ from, reason: nonEmpty(reason.trim()), to }),
          {
            onFailure: (error) =>
              Effect.succeed({
                blockedDates: null,
                count: 0,
                error: error.message,
                ok: false,
                unauthorized: isUnauthorized(error),
              }),
            onSuccess: ({ count }) =>
              hasValidBlockedFilter(filterFrom, filterTo)
                ? backend
                    .fetchBlockedDates(nonEmpty(filterFrom), nonEmpty(filterTo))
                    .pipe(
                      Effect.map((data) => [...data.blockedDates]),
                      Effect.orElseSucceed(() => null),
                      Effect.map((blockedDates) => ({
                        blockedDates,
                        count,
                        error: null,
                        ok: true,
                        unauthorized: false,
                      }))
                    )
                : Effect.succeed({
                    blockedDates: null,
                    count,
                    error: null,
                    ok: true,
                    unauthorized: false,
                  }),
          }
        );
    })
  );
}

export class UnblockPeriodCommand extends Command.Service<UnblockPeriodCommand>()(
  'lpst-admin/UnblockPeriod',
  {
    args: {
      dates: Schema.Array(Schema.String),
      filterFrom: Schema.String,
      filterTo: Schema.String,
    },
    success: UnblockResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ dates, filterFrom, filterTo }) =>
        Effect.gen(function* run() {
          const deleteResult = yield* toSimpleOutcome(
            backend.unblockDates(dates)
          );

          const refreshed =
            !deleteResult.unauthorized &&
            hasValidBlockedFilter(filterFrom, filterTo)
              ? yield* backend
                  .fetchBlockedDates(nonEmpty(filterFrom), nonEmpty(filterTo))
                  .pipe(
                    Effect.map((data) => [...data.blockedDates]),
                    Effect.orElseSucceed(() => null)
                  )
              : null;

          return {
            blockedDates: refreshed,
            error: deleteResult.error,
            isPeriod: dates.length > 1,
            ok: deleteResult.ok,
            unauthorized: deleteResult.unauthorized,
          };
        });
    })
  );
}

export const CopyTextCommand = Command.make(
  'CopyText',
  { args: { text: Schema.String } },
  ({ text }) =>
    Effect.tryPromise({
      catch: () => 'failed',
      try: async () => {
        const clipboard = globalThis.navigator?.clipboard;

        if (clipboard === undefined) {
          return false;
        }

        await clipboard.writeText(text);

        return true;
      },
    }).pipe(
      Effect.map((ok) => ({ ok })),
      Effect.orElseSucceed(() => ({ ok: false }))
    )
);

export class LoadGiftCardAnalyticsCommand extends Command.Service<LoadGiftCardAnalyticsCommand>()(
  'lpst-admin/LoadGiftCardAnalytics',
  {
    args: {
      compareYear: Schema.Finite,
      from: Schema.String,
      to: Schema.String,
    },
    success: GiftCardAnalyticsResultSchema,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* build() {
      const backend = yield* AdminBackend;

      return ({ compareYear, from, to }) =>
        Effect.match(
          backend.fetchGiftCardAnalytics({ compareYear, from, to }),
          {
            onFailure: (error) => ({
              data: null,
              error: error.message,
              ok: false,
              unauthorized: isUnauthorized(error),
            }),
            onSuccess: (data) => ({
              data,
              error: null,
              ok: true,
              unauthorized: false,
            }),
          }
        );
    })
  );
}

export const AdminCommandsLive = Layer.mergeAll(
  LoadSessionCommand.layer,
  SignInWithGoogleCommand.layer,
  SignInWithPasskeyCommand.layer,
  RegisterPasskeyCommand.layer,
  SignOutCommand.layer,
  LoadMenusCommand.layer,
  ToggleMenuCommand.layer,
  DeleteMenuCommand.layer,
  PickAndUploadMenuPdfCommand.layer,
  LoadAnnouncementCommand.layer,
  SaveAnnouncementCommand.layer,
  ToggleAnnouncementCommand.layer,
  LoadBookingsCommand.layer,
  ExportBookingsCsvCommand.layer,
  LoadBlockedDatesCommand.layer,
  BlockSingleDateCommand.layer,
  BlockDateRangeCommand.layer,
  UnblockPeriodCommand.layer,
  LoadGiftCardAnalyticsCommand.layer
);
