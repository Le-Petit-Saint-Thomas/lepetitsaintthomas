import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import { Command, Head, Router, Subscription, UiSchema } from 'effect/ui';
import { Html, HtmlHead, HtmlSubscription } from 'effect/ui/html';

import {
  BlockDateRangeCommand,
  BlockSingleDateCommand,
  CopyTextCommand,
  DeleteMenuCommand,
  ExportBookingsCsvCommand,
  LoadAnnouncementCommand,
  LoadBlockedDatesCommand,
  LoadBookingsCommand,
  LoadGiftCardAnalyticsCommand,
  LoadMenusCommand,
  LoadSessionCommand,
  PickAndUploadMenuPdfCommand,
  RegisterPasskeyCommand,
  SaveAnnouncementCommand,
  SignInWithGoogleCommand,
  SignInWithPasskeyCommand,
  SignOutCommand,
  ToggleAnnouncementCommand,
  ToggleMenuCommand,
  UnblockPeriodCommand,
} from './app/AdminCommands.ts';
import {
  AdminUserSchema,
  AnnouncementSchema,
  BlockedDateSchema,
  BlockedPeriodSchema,
  BookingCategorySchema,
  BookingListResponseSchema,
  BookingSchema,
  DEFAULT_PROPERTY_ID,
  GiftCardAnalyticsResponseSchema,
  GiftCardChartModeSchema,
  GiftCardPresetIdSchema,
  MenuSchema,
  MenuTypeSchema,
  PropertyIdSchema,
  ToastItemSchema,
} from './domain/models.ts';
import type { PropertyId, ToastItem, ToastTone } from './domain/models.ts';
import {
  defaultCompareYear,
  isValidAnalyticsRange,
  resolvePeriodPreset,
  yearOfIso,
} from './lib/gift-card-analytics.ts';
import { AdminRoute } from './routes.ts';
import { AdminToastStack } from './ui/Primitives.ts';
import { AnnouncementView, FORMAT_SNIPPETS } from './views/AnnouncementView.ts';
import { AvailabilityView } from './views/AvailabilityView.ts';
import { BOOKINGS_PAGE_SIZE, BookingsView } from './views/BookingsView.ts';
import { GiftCardsView } from './views/GiftCardsView.ts';
import { HomeView } from './views/HomeView.ts';
import type { AdminSectionId } from './views/HomeView.ts';
import { LoginView } from './views/LoginView.ts';
import { MenusView } from './views/MenusView.ts';
import { ShellView } from './views/ShellView.ts';

const AdminNavigation = Router.navigable(AdminRoute);

const SectionIdSchema = Schema.Literals([
  'menus',
  'announcement',
  'bookings',
  'availability',
  'giftCards',
]);

const FormatSnippetSchema = Schema.Literals([
  'bold',
  'italic',
  'h2',
  'h3',
  'paragraph',
  'bulletList',
  'orderedList',
  'link',
]);

const CategoryFilterSchema = Schema.Union([
  Schema.Literal(''),
  BookingCategorySchema,
]);

export const AdminMessage = UiSchema.TaggedEnum({
  AnnouncementLoaded: {
    announcement: Schema.NullOr(AnnouncementSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  AnnouncementSaved: {
    announcement: Schema.NullOr(AnnouncementSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  AnnouncementToggled: {
    announcement: Schema.NullOr(AnnouncementSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  BlockedDatesLoaded: {
    blockedDates: Schema.Array(BlockedDateSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  BookingsCsvExported: {
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  BookingsLoaded: {
    data: Schema.NullOr(BookingListResponseSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  CancelledDeleteMenu: {},
  CancelledUnblockPeriod: {},
  ChangedAnnouncementContent: { value: Schema.String },
  ChangedAnnouncementTitle: { value: Schema.String },
  ChangedBlockedFilterFrom: { value: Schema.String },
  ChangedBlockedFilterTo: { value: Schema.String },
  ChangedBookingArrivalFilter: { value: Schema.String },
  ChangedBookingCategoryFilter: { value: CategoryFilterSchema },
  ChangedBookingCreatedFilter: { value: Schema.String },
  ChangedGiftCardChartMode: { mode: GiftCardChartModeSchema },
  ChangedGiftCardCompareYear: { year: Schema.Finite },
  ChangedGiftCardFrom: { value: Schema.String },
  ChangedGiftCardTo: { value: Schema.String },
  ChangedRangeFrom: { value: Schema.String },
  ChangedRangeReason: { value: Schema.String },
  ChangedRangeTo: { value: Schema.String },
  ChangedRoute: { route: AdminRoute },
  ChangedSingleDate: { value: Schema.String },
  ChangedSingleReason: { value: Schema.String },
  ClosedMobileDrawer: {},
  ConfirmedDeleteMenu: {},
  ConfirmedUnblockPeriod: {},
  CopiedCellText: { text: Schema.String },
  CopyCompleted: { ok: Schema.Boolean },
  DismissedToast: { id: Schema.String },
  GiftCardAnalyticsLoaded: {
    data: Schema.NullOr(GiftCardAnalyticsResponseSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  GoogleSignInResult: {
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  HoveredGiftCardChartIndex: { index: Schema.NullOr(Schema.Finite) },
  InsertedAnnouncementSnippet: { snippet: FormatSnippetSchema },
  MenuDeleted: {
    error: Schema.NullOr(Schema.String),
    menus: Schema.NullOr(Schema.Array(MenuSchema)),
    ok: Schema.Boolean,
  },
  MenuToggled: {
    error: Schema.NullOr(Schema.String),
    menus: Schema.NullOr(Schema.Array(MenuSchema)),
    ok: Schema.Boolean,
  },
  MenuUploaded: {
    cancelled: Schema.Boolean,
    error: Schema.NullOr(Schema.String),
    menus: Schema.NullOr(Schema.Array(MenuSchema)),
    ok: Schema.Boolean,
  },
  MenusLoaded: {
    error: Schema.NullOr(Schema.String),
    menus: Schema.Array(MenuSchema),
    ok: Schema.Boolean,
  },
  NavigatedHome: {},
  NavigatedNextBookingsPage: {},
  NavigatedPrevBookingsPage: {},
  NavigatedSection: { section: SectionIdSchema },
  OpenedMobileDrawer: {},
  PasskeyRegistered: { ok: Schema.Boolean },
  PasskeySignInCompleted: {
    ok: Schema.Boolean,
    user: Schema.NullOr(AdminUserSchema),
  },
  PeriodUnblocked: {
    blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
    error: Schema.NullOr(Schema.String),
    isPeriod: Schema.Boolean,
    ok: Schema.Boolean,
  },
  RangeBlocked: {
    blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
    count: Schema.Finite,
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  RequestedBlockRange: {},
  RequestedBlockSingle: {},
  RequestedDeleteMenu: { type: MenuTypeSchema },
  RequestedExportBookingsCsv: {},
  RequestedGoogleSignIn: {},
  RequestedPasskeySignIn: {},
  RequestedRegisterPasskey: {},
  RequestedRetryAnnouncement: {},
  RequestedRetryBlockedDates: {},
  RequestedRetryBookings: {},
  RequestedRetryGiftCards: {},
  RequestedRetryMenus: {},
  RequestedSaveAnnouncement: {},
  RequestedSignOut: {},
  RequestedToggleAnnouncement: {},
  RequestedToggleMenu: { type: MenuTypeSchema },
  RequestedUnblockPeriod: { period: BlockedPeriodSchema },
  RequestedUploadMenu: { isActive: Schema.Boolean, type: MenuTypeSchema },
  SelectedGiftCardPreset: { preset: GiftCardPresetIdSchema },
  SelectedProperty: { propertyId: PropertyIdSchema },
  SessionLoaded: {
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    todayIso: Schema.String,
    user: Schema.NullOr(AdminUserSchema),
  },
  SignedOut: {
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
  SingleDateBlocked: {
    blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
  },
});

export type AdminMessage = typeof AdminMessage.Type;

const AdminModelSchema = Schema.Struct({
  activePropertyId: PropertyIdSchema,
  announcement: Schema.NullOr(AnnouncementSchema),
  announcementContentDraft: Schema.String,
  announcementError: Schema.NullOr(Schema.String),
  announcementIsActiveDraft: Schema.Boolean,
  announcementLoading: Schema.Boolean,
  announcementSaving: Schema.Boolean,
  announcementTitleDraft: Schema.String,
  announcementToggling: Schema.Boolean,
  authStatus: Schema.Literals(['checking', 'authenticated', 'unauthenticated']),
  blockedDates: Schema.Array(BlockedDateSchema),
  blockedDatesError: Schema.NullOr(Schema.String),
  blockedDatesLoading: Schema.Boolean,
  blockedFilterFrom: Schema.String,
  blockedFilterTo: Schema.String,
  blockingRange: Schema.Boolean,
  blockingSingle: Schema.Boolean,
  bookingArrivalFilter: Schema.String,
  bookingCategoryFilter: CategoryFilterSchema,
  bookingCreatedFilter: Schema.String,
  bookings: Schema.Array(BookingSchema),
  bookingsError: Schema.NullOr(Schema.String),
  bookingsExporting: Schema.Boolean,
  bookingsLoading: Schema.Boolean,
  bookingsPage: Schema.Finite,
  bookingsTotal: Schema.Finite,
  confirmDeleteMenuType: Schema.NullOr(MenuTypeSchema),
  confirmUnblockPeriod: Schema.NullOr(BlockedPeriodSchema),
  giftCardAnalytics: Schema.NullOr(GiftCardAnalyticsResponseSchema),
  giftCardChartMode: GiftCardChartModeSchema,
  giftCardCompareYear: Schema.Finite,
  giftCardError: Schema.NullOr(Schema.String),
  giftCardFrom: Schema.String,
  giftCardHoverIndex: Schema.NullOr(Schema.Finite),
  giftCardLoading: Schema.Boolean,
  giftCardRangeError: Schema.NullOr(Schema.String),
  giftCardTo: Schema.String,
  menuBusyType: Schema.NullOr(MenuTypeSchema),
  menus: Schema.Array(MenuSchema),
  menusError: Schema.NullOr(Schema.String),
  menusLoading: Schema.Boolean,
  mobileDrawerOpen: Schema.Boolean,
  nextToastSeq: Schema.Finite,
  passkeyState: Schema.Literals(['idle', 'added', 'failed']),
  rangeFrom: Schema.String,
  rangeReason: Schema.String,
  rangeTo: Schema.String,
  route: AdminRoute,
  singleDate: Schema.String,
  singleReason: Schema.String,
  todayIso: Schema.String,
  toasts: Schema.Array(ToastItemSchema),
  unblocking: Schema.Boolean,
  user: Schema.NullOr(AdminUserSchema),
});

type AdminModel = typeof AdminModelSchema.Type;

interface ToastPatch {
  readonly nextToastSeq: number;
  readonly toasts: readonly ToastItem[];
}

const appendToast = (
  toasts: readonly ToastItem[],
  seq: number,
  message: string,
  tone: ToastTone
): ToastPatch => ({
  nextToastSeq: seq + 1,
  toasts: [...toasts.slice(-3), { id: `toast_${String(seq)}`, message, tone }],
});

const sectionPusher: Readonly<
  Record<AdminSectionId, () => ReturnType<typeof AdminNavigation.Menus.push>>
> = {
  announcement: () => AdminNavigation.Announcement.push(),
  availability: () => AdminNavigation.Availability.push(),
  bookings: () => AdminNavigation.Bookings.push(),
  giftCards: () => AdminNavigation.GiftCards.push(),
  menus: () => AdminNavigation.Menus.push(),
};

const pageTitleOfRoute = (route: AdminRoute): string =>
  AdminRoute.match(route, {
    Announcement: () => 'Annonce Popup',
    Availability: () => 'Disponibilités',
    Bookings: () => 'Réservations',
    GiftCards: () => 'Bons cadeaux',
    Home: () => 'Administration',
    Menus: () => 'Menus',
    NotFound: () => 'Page introuvable',
  });

const makeLoadMenusCommand = () =>
  LoadMenusCommand.make({}).pipe(
    Command.map((res) =>
      AdminMessage.MenusLoaded({
        error: res.error,
        menus: [...res.menus],
        ok: res.ok,
      })
    )
  );

const makeLoadAnnouncementCommand = () =>
  LoadAnnouncementCommand.make({}).pipe(
    Command.map((res) =>
      AdminMessage.AnnouncementLoaded({
        announcement: res.announcement,
        error: res.error,
        ok: res.ok,
      })
    )
  );

const makeLoadBookingsCommand = (pageNumber: number) =>
  LoadBookingsCommand.make({
    pageNumber,
    pageSize: BOOKINGS_PAGE_SIZE,
  }).pipe(
    Command.map((res) =>
      AdminMessage.BookingsLoaded({
        data: res.data,
        error: res.error,
        ok: res.ok,
      })
    )
  );

const makeLoadBlockedDatesCommand = (from: string, to: string) =>
  LoadBlockedDatesCommand.make({ from, to }).pipe(
    Command.map((res) =>
      AdminMessage.BlockedDatesLoaded({
        blockedDates: [...res.blockedDates],
        error: res.error,
        ok: res.ok,
      })
    )
  );

const makeLoadGiftCardAnalyticsCommand = (
  from: string,
  to: string,
  compareYear: number
) =>
  LoadGiftCardAnalyticsCommand.make({ compareYear, from, to }).pipe(
    Command.map((res) =>
      AdminMessage.GiftCardAnalyticsLoaded({
        data: res.data,
        error: res.error,
        ok: res.ok,
      })
    )
  );

interface GiftCardLoadState {
  readonly compareYear: number;
  readonly from: string;
  readonly to: string;
}

const makeRouteLoadCommand = (
  route: AdminRoute,
  propertyId: PropertyId,
  bookingsPage: number,
  blockedFilterFrom: string,
  blockedFilterTo: string,
  giftCards: GiftCardLoadState
) => {
  if (propertyId !== 'lpst') {
    return null;
  }

  return AdminRoute.match(route, {
    Announcement: () => makeLoadAnnouncementCommand(),
    Availability: () =>
      makeLoadBlockedDatesCommand(blockedFilterFrom, blockedFilterTo),
    Bookings: () => makeLoadBookingsCommand(bookingsPage),
    GiftCards: () =>
      giftCards.from.length > 0 &&
      giftCards.to.length > 0 &&
      isValidAnalyticsRange(giftCards.from, giftCards.to)
        ? makeLoadGiftCardAnalyticsCommand(
            giftCards.from,
            giftCards.to,
            giftCards.compareYear
          )
        : null,
    Home: () => null,
    Menus: () => makeLoadMenusCommand(),
    NotFound: () => null,
  });
};

const makeRouteLoadingPatch = (
  model: AdminModel,
  route: AdminRoute,
  propertyId: PropertyId
) => {
  const isLpst = propertyId === 'lpst';
  const announcementLoading = route._tag === 'Announcement' && isLpst;
  const blockedDatesLoading = route._tag === 'Availability' && isLpst;
  const bookingsLoading = route._tag === 'Bookings' && isLpst;
  const giftCardLoading = route._tag === 'GiftCards' && isLpst;
  const menusLoading = route._tag === 'Menus' && isLpst;

  return {
    announcementError: announcementLoading ? null : model.announcementError,
    announcementLoading,
    blockedDatesError: blockedDatesLoading ? null : model.blockedDatesError,
    blockedDatesLoading,
    bookingsError: bookingsLoading ? null : model.bookingsError,
    bookingsLoading,
    giftCardError: giftCardLoading ? null : model.giftCardError,
    giftCardLoading,
    menusError: menusLoading ? null : model.menusError,
    menusLoading,
  };
};

const makeInitialModel = (route: AdminRoute): AdminModel => ({
  activePropertyId: DEFAULT_PROPERTY_ID,
  announcement: null,
  announcementContentDraft: '',
  announcementError: null,
  announcementIsActiveDraft: false,
  announcementLoading: false,
  announcementSaving: false,
  announcementTitleDraft: '',
  announcementToggling: false,
  authStatus: 'checking',
  blockedDates: [],
  blockedDatesError: null,
  blockedDatesLoading: false,
  blockedFilterFrom: '',
  blockedFilterTo: '',
  blockingRange: false,
  blockingSingle: false,
  bookingArrivalFilter: '',
  bookingCategoryFilter: '',
  bookingCreatedFilter: '',
  bookings: [],
  bookingsError: null,
  bookingsExporting: false,
  bookingsLoading: false,
  bookingsPage: 1,
  bookingsTotal: 0,
  confirmDeleteMenuType: null,
  confirmUnblockPeriod: null,
  giftCardAnalytics: null,
  giftCardChartMode: 'cumulative',
  giftCardCompareYear: 2025,
  giftCardError: null,
  giftCardFrom: '',
  giftCardHoverIndex: null,
  giftCardLoading: false,
  giftCardRangeError: null,
  giftCardTo: '',
  menuBusyType: null,
  menus: [],
  menusError: null,
  menusLoading: false,
  mobileDrawerOpen: false,
  nextToastSeq: 1,
  passkeyState: 'idle',
  rangeFrom: '',
  rangeReason: '',
  rangeTo: '',
  route,
  singleDate: '',
  singleReason: '',
  todayIso: '',
  toasts: [],
  unblocking: false,
  user: null,
});

export const AdminApp = Html.component({
  message: AdminMessage,
  model: AdminModelSchema,
  name: 'LpstAdminApp',
  props: Schema.Struct({ route: AdminRoute }),
}).make({
  head: ({ model }) => [
    Head.title(`${pageTitleOfRoute(model.route)} — Le Petit Saint Thomas`),
    HtmlHead.lang('fr'),
  ],

  init: ($) => {
    const initialModel = makeInitialModel($.props.route);

    return $.set(initialModel).run(
      LoadSessionCommand.make({}).pipe(
        Command.map((res) =>
          AdminMessage.SessionLoaded({
            error: res.error,
            ok: res.ok,
            todayIso: res.todayIso,
            user: res.user,
          })
        )
      )
    );
  },

  subscriptions: ({ model }) => [
    Router.subscription(AdminRoute, model.route, (route) =>
      AdminMessage.ChangedRoute({ route })
    ),
    model.mobileDrawerOpen &&
      HtmlSubscription.keySequences([
        {
          key: 'Escape',
          message: AdminMessage.ClosedMobileDrawer(),
          whileModal: true,
          whileTyping: true,
        },
      ]),
    model.confirmDeleteMenuType !== null &&
      HtmlSubscription.keySequences([
        {
          key: 'Escape',
          message: AdminMessage.CancelledDeleteMenu(),
          whileModal: true,
          whileTyping: true,
        },
      ]),
    model.confirmUnblockPeriod !== null &&
      HtmlSubscription.keySequences([
        {
          key: 'Escape',
          message: AdminMessage.CancelledUnblockPeriod(),
          whileModal: true,
          whileTyping: true,
        },
      ]),
    model.toasts[0] !== undefined &&
      Subscription.make('toastAutoDismiss', model.toasts[0].id, (toastId) =>
        Stream.fromEffect(
          Effect.sleep('4 seconds').pipe(
            Effect.as(AdminMessage.DismissedToast({ id: toastId }))
          )
        )
      ),
  ],

  update: {
    AnnouncementLoaded: ($, { announcement, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return ok && announcement !== null
        ? $.evolve({
            announcement,
            announcementContentDraft: announcement.content,
            announcementError: null,
            announcementIsActiveDraft: announcement.isActive,
            announcementLoading: false,
            announcementTitleDraft: announcement.title,
          })
        : $.evolve({
            announcementError: error ?? 'Erreur lors du chargement',
            announcementLoading: false,
          });
    },

    AnnouncementSaved: ($, { announcement, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (ok && announcement !== null) {
        return $.evolve({
          announcement,
          announcementContentDraft: announcement.content,
          announcementIsActiveDraft: announcement.isActive,
          announcementSaving: false,
          announcementTitleDraft: announcement.title,
          ...appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'Annonce mise à jour',
            'success'
          ),
        });
      }

      return $.evolve({
        announcementSaving: false,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          error ?? 'Erreur lors de la mise à jour',
          'error'
        ),
      });
    },

    AnnouncementToggled: ($, { announcement, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (ok && announcement !== null) {
        return $.evolve({
          announcement,
          announcementIsActiveDraft: announcement.isActive,
          announcementToggling: false,
          ...appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            announcement.isActive ? 'Annonce activée' : 'Annonce désactivée',
            'success'
          ),
        });
      }

      return $.evolve({
        announcementToggling: false,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          error ?? 'Erreur lors de la mise à jour',
          'error'
        ),
      });
    },

    BlockedDatesLoaded: ($, { blockedDates, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return ok
        ? $.evolve({
            blockedDates: [...blockedDates],
            blockedDatesError: null,
            blockedDatesLoading: false,
          })
        : $.evolve({
            blockedDatesError:
              error ?? 'Erreur lors du chargement des dates bloquées',
            blockedDatesLoading: false,
          });
    },

    BookingsCsvExported: ($, { error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return $.evolve({
        bookingsExporting: false,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          ok ? 'Export CSV téléchargé' : (error ?? "Erreur lors de l'export"),
          ok ? 'success' : 'error'
        ),
      });
    },

    BookingsLoaded: ($, { data, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return ok && data !== null
        ? $.evolve({
            bookings: [...data.bookings],
            bookingsError: null,
            bookingsLoading: false,
            bookingsTotal: data.count,
          })
        : $.evolve({
            bookingsError:
              error ?? 'Erreur lors du chargement des réservations',
            bookingsLoading: false,
          });
    },

    CancelledDeleteMenu: ($) => $.evolve({ confirmDeleteMenuType: null }),

    CancelledUnblockPeriod: ($) => $.evolve({ confirmUnblockPeriod: null }),

    ChangedAnnouncementContent: ($, { value }) =>
      $.evolve({ announcementContentDraft: value }),

    ChangedAnnouncementTitle: ($, { value }) =>
      $.evolve({ announcementTitleDraft: value }),

    ChangedBlockedFilterFrom: ($, { value }) =>
      $.evolve({
        blockedDatesError: null,
        blockedDatesLoading: true,
        blockedFilterFrom: value,
      }).run(makeLoadBlockedDatesCommand(value, $.model.blockedFilterTo)),

    ChangedBlockedFilterTo: ($, { value }) =>
      $.evolve({
        blockedDatesError: null,
        blockedDatesLoading: true,
        blockedFilterTo: value,
      }).run(makeLoadBlockedDatesCommand($.model.blockedFilterFrom, value)),

    ChangedBookingArrivalFilter: ($, { value }) =>
      $.evolve({ bookingArrivalFilter: value }),

    ChangedBookingCategoryFilter: ($, { value }) =>
      $.evolve({ bookingCategoryFilter: value }),

    ChangedBookingCreatedFilter: ($, { value }) =>
      $.evolve({ bookingCreatedFilter: value }),

    ChangedGiftCardChartMode: ($, { mode }) =>
      $.evolve({ giftCardChartMode: mode, giftCardHoverIndex: null }),

    ChangedGiftCardCompareYear: ($, { year }) => {
      if (
        $.model.giftCardFrom.length === 0 ||
        $.model.giftCardTo.length === 0 ||
        !isValidAnalyticsRange($.model.giftCardFrom, $.model.giftCardTo)
      ) {
        return $.evolve({ giftCardCompareYear: year });
      }

      return $.evolve({
        giftCardCompareYear: year,
        giftCardError: null,
        giftCardHoverIndex: null,
        giftCardLoading: true,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          $.model.giftCardFrom,
          $.model.giftCardTo,
          year
        )
      );
    },

    ChangedGiftCardFrom: ($, { value }) => {
      const nextTo = $.model.giftCardTo;

      if (value.length === 0 || nextTo.length === 0) {
        return $.evolve({ giftCardFrom: value, giftCardRangeError: null });
      }

      const nextCompareYear =
        $.model.giftCardFrom.length > 0 &&
        yearOfIso(value) !== yearOfIso($.model.giftCardFrom)
          ? defaultCompareYear(value)
          : $.model.giftCardCompareYear;

      if (value > nextTo) {
        return $.evolve({
          giftCardCompareYear: nextCompareYear,
          giftCardFrom: value,
          giftCardRangeError:
            'La date de début doit précéder ou égaler la date de fin',
        });
      }

      if (!isValidAnalyticsRange(value, nextTo)) {
        return $.evolve({
          giftCardCompareYear: nextCompareYear,
          giftCardFrom: value,
          giftCardRangeError: 'La période sélectionnée est trop longue',
        });
      }

      return $.evolve({
        giftCardCompareYear: nextCompareYear,
        giftCardError: null,
        giftCardFrom: value,
        giftCardHoverIndex: null,
        giftCardLoading: true,
        giftCardRangeError: null,
      }).run(makeLoadGiftCardAnalyticsCommand(value, nextTo, nextCompareYear));
    },

    ChangedGiftCardTo: ($, { value }) => {
      const nextFrom = $.model.giftCardFrom;

      if (nextFrom.length === 0 || value.length === 0) {
        return $.evolve({ giftCardRangeError: null, giftCardTo: value });
      }

      if (nextFrom > value) {
        return $.evolve({
          giftCardRangeError:
            'La date de début doit précéder ou égaler la date de fin',
          giftCardTo: value,
        });
      }

      if (!isValidAnalyticsRange(nextFrom, value)) {
        return $.evolve({
          giftCardRangeError: 'La période sélectionnée est trop longue',
          giftCardTo: value,
        });
      }

      return $.evolve({
        giftCardError: null,
        giftCardHoverIndex: null,
        giftCardLoading: true,
        giftCardRangeError: null,
        giftCardTo: value,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          nextFrom,
          value,
          $.model.giftCardCompareYear
        )
      );
    },

    ChangedRangeFrom: ($, { value }) => $.evolve({ rangeFrom: value }),

    ChangedRangeReason: ($, { value }) => $.evolve({ rangeReason: value }),

    ChangedRangeTo: ($, { value }) => $.evolve({ rangeTo: value }),

    ChangedRoute: ($, { route }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.evolve({ mobileDrawerOpen: false, route });
      }

      const loadCommand = makeRouteLoadCommand(
        route,
        $.model.activePropertyId,
        $.model.bookingsPage,
        $.model.blockedFilterFrom,
        $.model.blockedFilterTo,
        {
          compareYear: $.model.giftCardCompareYear,
          from: $.model.giftCardFrom,
          to: $.model.giftCardTo,
        }
      );

      const loadingPatch = {
        ...makeRouteLoadingPatch($.model, route, $.model.activePropertyId),
        mobileDrawerOpen: false,
        route,
      };

      return loadCommand !== null
        ? $.evolve(loadingPatch).run(loadCommand)
        : $.evolve(loadingPatch);
    },

    ChangedSingleDate: ($, { value }) => $.evolve({ singleDate: value }),

    ChangedSingleReason: ($, { value }) => $.evolve({ singleReason: value }),

    ClosedMobileDrawer: ($) => $.evolve({ mobileDrawerOpen: false }),

    ConfirmedDeleteMenu: ($) => {
      const target = $.model.confirmDeleteMenuType;

      if (target === null) {
        return $.model;
      }

      return $.evolve({ menuBusyType: target }).run(
        DeleteMenuCommand.make({ type: target }).pipe(
          Command.map((res) =>
            AdminMessage.MenuDeleted({
              error: res.error,
              menus: res.menus === null ? null : [...res.menus],
              ok: res.ok,
            })
          )
        )
      );
    },

    ConfirmedUnblockPeriod: ($) => {
      const period = $.model.confirmUnblockPeriod;

      if (period === null) {
        return $.model;
      }

      return $.evolve({ unblocking: true }).run(
        UnblockPeriodCommand.make({
          dates: [...period.dates],
          filterFrom: $.model.blockedFilterFrom,
          filterTo: $.model.blockedFilterTo,
        }).pipe(
          Command.map((res) =>
            AdminMessage.PeriodUnblocked({
              blockedDates:
                res.blockedDates === null ? null : [...res.blockedDates],
              error: res.error,
              isPeriod: res.isPeriod,
              ok: res.ok,
            })
          )
        )
      );
    },

    CopiedCellText: ($, { text }) =>
      $.run(
        CopyTextCommand.make({ text }).pipe(
          Command.map((res) => AdminMessage.CopyCompleted({ ok: res.ok }))
        )
      ),

    CopyCompleted: ($, { ok }) => {
      if ($.model.authStatus !== 'authenticated' || !ok) {
        return $.model;
      }

      return $.evolve(
        appendToast($.model.toasts, $.model.nextToastSeq, 'Copié', 'success')
      );
    },

    DismissedToast: ($, { id }) =>
      $.evolve({
        toasts: $.model.toasts.filter((toast) => toast.id !== id),
      }),

    GiftCardAnalyticsLoaded: ($, { data, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return ok && data !== null
        ? $.evolve({
            giftCardAnalytics: data,
            giftCardError: null,
            giftCardHoverIndex: null,
            giftCardLoading: false,
          })
        : $.evolve({
            giftCardError:
              error ??
              'Erreur lors du chargement des statistiques de bons cadeaux',
            giftCardLoading: false,
          });
    },

    GoogleSignInResult: ($, { error, ok }) => {
      if ($.model.authStatus === 'authenticated' || ok) {
        return $.model;
      }

      return $.evolve(
        appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          error ?? 'Connexion Google indisponible',
          'error'
        )
      );
    },

    HoveredGiftCardChartIndex: ($, { index }) =>
      $.evolve({ giftCardHoverIndex: index }),

    InsertedAnnouncementSnippet: ($, { snippet }) => {
      const addition = FORMAT_SNIPPETS[snippet];
      const existing = $.model.announcementContentDraft;
      const next =
        existing.trim().length === 0 ? addition : `${existing}\n${addition}`;

      return $.evolve({ announcementContentDraft: next });
    },

    MenuDeleted: ($, { error, menus, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return $.evolve({
        confirmDeleteMenuType: null,
        menuBusyType: null,
        menus: menus === null ? $.model.menus : [...menus],
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          ok ? 'Menu supprimé' : (error ?? 'Erreur lors de la suppression'),
          ok ? 'success' : 'error'
        ),
      });
    },

    MenuToggled: ($, { error, menus, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return $.evolve({
        menuBusyType: null,
        menus: menus === null ? $.model.menus : [...menus],
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          ok
            ? 'Statut du menu mis à jour'
            : (error ?? 'Erreur lors de la mise à jour'),
          ok ? 'success' : 'error'
        ),
      });
    },

    MenuUploaded: ($, { cancelled, error, menus, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (cancelled) {
        return $.evolve({ menuBusyType: null });
      }

      return $.evolve({
        menuBusyType: null,
        menus: menus === null ? $.model.menus : [...menus],
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          ok
            ? 'PDF téléchargé avec succès'
            : (error ?? 'Erreur lors du téléchargement'),
          ok ? 'success' : 'error'
        ),
      });
    },

    MenusLoaded: ($, { error, menus, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return ok
        ? $.evolve({
            menus: [...menus],
            menusError: null,
            menusLoading: false,
          })
        : $.evolve({
            menusError: error ?? 'Erreur lors du chargement des menus',
            menusLoading: false,
          });
    },

    NavigatedHome: ($) =>
      $.evolve({ mobileDrawerOpen: false }).run(
        AdminNavigation.Home.push().pipe(Command.asNoop)
      ),

    NavigatedNextBookingsPage: ($) => {
      const totalPages = Math.max(
        1,
        Math.ceil($.model.bookingsTotal / BOOKINGS_PAGE_SIZE)
      );
      const nextPage = Math.min(totalPages, $.model.bookingsPage + 1);

      if (nextPage === $.model.bookingsPage) {
        return $.model;
      }

      return $.evolve({
        bookingsError: null,
        bookingsLoading: true,
        bookingsPage: nextPage,
      }).run(makeLoadBookingsCommand(nextPage));
    },

    NavigatedPrevBookingsPage: ($) => {
      const prevPage = Math.max(1, $.model.bookingsPage - 1);

      if (prevPage === $.model.bookingsPage) {
        return $.model;
      }

      return $.evolve({
        bookingsError: null,
        bookingsLoading: true,
        bookingsPage: prevPage,
      }).run(makeLoadBookingsCommand(prevPage));
    },

    NavigatedSection: ($, { section }) =>
      $.evolve({ mobileDrawerOpen: false }).run(
        sectionPusher[section]().pipe(Command.asNoop)
      ),

    OpenedMobileDrawer: ($) => $.evolve({ mobileDrawerOpen: true }),

    PasskeyRegistered: ($, { ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return $.evolve({
        passkeyState: ok ? 'added' : 'failed',
      });
    },

    PasskeySignInCompleted: ($, { ok, user }) => {
      if ($.model.authStatus === 'authenticated') {
        return $.model;
      }

      if (!ok || user === null) {
        return $.evolve({ passkeyState: 'failed' });
      }

      const loadCommand = makeRouteLoadCommand(
        $.model.route,
        $.model.activePropertyId,
        $.model.bookingsPage,
        $.model.blockedFilterFrom,
        $.model.blockedFilterTo,
        {
          compareYear: $.model.giftCardCompareYear,
          from: $.model.giftCardFrom,
          to: $.model.giftCardTo,
        }
      );

      const patch = {
        ...makeRouteLoadingPatch(
          $.model,
          $.model.route,
          $.model.activePropertyId
        ),
        authStatus: 'authenticated' as const,
        passkeyState: 'idle' as const,
        user,
      };

      return loadCommand !== null
        ? $.evolve(patch).run(loadCommand)
        : $.evolve(patch);
    },

    PeriodUnblocked: ($, { blockedDates, error, isPeriod, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      let toastMessage = error ?? 'Erreur lors du déblocage';

      if (ok) {
        toastMessage = isPeriod ? 'Période débloquée' : 'Date débloquée';
      }

      return $.evolve({
        blockedDates:
          blockedDates === null ? $.model.blockedDates : [...blockedDates],
        confirmUnblockPeriod: ok ? null : $.model.confirmUnblockPeriod,
        unblocking: false,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          toastMessage,
          ok ? 'success' : 'error'
        ),
      });
    },

    RangeBlocked: ($, { blockedDates, count, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (ok) {
        const successMessage =
          count > 0
            ? `${String(count)} date${count > 1 ? 's' : ''} bloquée${count > 1 ? 's' : ''}`
            : 'Période bloquée';

        return $.evolve({
          blockedDates:
            blockedDates === null ? $.model.blockedDates : [...blockedDates],
          blockingRange: false,
          rangeFrom: '',
          rangeReason: '',
          rangeTo: '',
          ...appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            successMessage,
            'success'
          ),
        });
      }

      return $.evolve({
        blockingRange: false,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          error ?? 'Erreur lors du blocage',
          'error'
        ),
      });
    },

    RequestedBlockRange: ($) => {
      if (
        $.model.rangeFrom.trim().length === 0 ||
        $.model.rangeTo.trim().length === 0
      ) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'Veuillez choisir une date de début et de fin',
            'error'
          )
        );
      }

      if ($.model.rangeFrom > $.model.rangeTo) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'La date de début doit précéder la date de fin',
            'error'
          )
        );
      }

      return $.evolve({ blockingRange: true }).run(
        BlockDateRangeCommand.make({
          filterFrom: $.model.blockedFilterFrom,
          filterTo: $.model.blockedFilterTo,
          from: $.model.rangeFrom,
          reason: $.model.rangeReason,
          to: $.model.rangeTo,
        }).pipe(
          Command.map((res) =>
            AdminMessage.RangeBlocked({
              blockedDates:
                res.blockedDates === null ? null : [...res.blockedDates],
              count: res.count,
              error: res.error,
              ok: res.ok,
            })
          )
        )
      );
    },

    RequestedBlockSingle: ($) => {
      if ($.model.singleDate.trim().length === 0) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'Veuillez choisir une date',
            'error'
          )
        );
      }

      return $.evolve({ blockingSingle: true }).run(
        BlockSingleDateCommand.make({
          date: $.model.singleDate,
          filterFrom: $.model.blockedFilterFrom,
          filterTo: $.model.blockedFilterTo,
          reason: $.model.singleReason,
        }).pipe(
          Command.map((res) =>
            AdminMessage.SingleDateBlocked({
              blockedDates:
                res.blockedDates === null ? null : [...res.blockedDates],
              error: res.error,
              ok: res.ok,
            })
          )
        )
      );
    },

    RequestedDeleteMenu: ($, { type }) =>
      $.evolve({ confirmDeleteMenuType: type }),

    RequestedExportBookingsCsv: ($) =>
      $.evolve({ bookingsExporting: true }).run(
        ExportBookingsCsvCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.BookingsCsvExported({ error: res.error, ok: res.ok })
          )
        )
      ),

    RequestedGoogleSignIn: ($) =>
      $.run(
        SignInWithGoogleCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.GoogleSignInResult({ error: res.error, ok: res.ok })
          )
        )
      ),

    RequestedPasskeySignIn: ($) =>
      $.run(
        SignInWithPasskeyCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.PasskeySignInCompleted({ ok: res.ok, user: res.user })
          )
        )
      ),

    RequestedRegisterPasskey: ($) =>
      $.run(
        RegisterPasskeyCommand.make({}).pipe(
          Command.map((res) => AdminMessage.PasskeyRegistered({ ok: res.ok }))
        )
      ),

    RequestedRetryAnnouncement: ($) =>
      $.evolve({ announcementError: null, announcementLoading: true }).run(
        makeLoadAnnouncementCommand()
      ),

    RequestedRetryBlockedDates: ($) =>
      $.evolve({ blockedDatesError: null, blockedDatesLoading: true }).run(
        makeLoadBlockedDatesCommand(
          $.model.blockedFilterFrom,
          $.model.blockedFilterTo
        )
      ),

    RequestedRetryBookings: ($) =>
      $.evolve({ bookingsError: null, bookingsLoading: true }).run(
        makeLoadBookingsCommand($.model.bookingsPage)
      ),

    RequestedRetryGiftCards: ($) => {
      if (
        $.model.giftCardFrom.length === 0 ||
        $.model.giftCardTo.length === 0 ||
        !isValidAnalyticsRange($.model.giftCardFrom, $.model.giftCardTo)
      ) {
        return $.model;
      }

      return $.evolve({ giftCardError: null, giftCardLoading: true }).run(
        makeLoadGiftCardAnalyticsCommand(
          $.model.giftCardFrom,
          $.model.giftCardTo,
          $.model.giftCardCompareYear
        )
      );
    },

    RequestedRetryMenus: ($) =>
      $.evolve({ menusError: null, menusLoading: true }).run(
        makeLoadMenusCommand()
      ),

    RequestedSaveAnnouncement: ($) => {
      if ($.model.announcementTitleDraft.trim().length === 0) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'Le titre est requis',
            'error'
          )
        );
      }

      const trimmedContent = $.model.announcementContentDraft.trim();

      if (trimmedContent.length === 0 || trimmedContent === '<p></p>') {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'Le contenu est requis',
            'error'
          )
        );
      }

      return $.evolve({ announcementSaving: true }).run(
        SaveAnnouncementCommand.make({
          content: trimmedContent,
          isActive: $.model.announcementIsActiveDraft,
          title: $.model.announcementTitleDraft.trim(),
        }).pipe(
          Command.map((res) =>
            AdminMessage.AnnouncementSaved({
              announcement: res.announcement,
              error: res.error,
              ok: res.ok,
            })
          )
        )
      );
    },

    RequestedSignOut: ($) =>
      $.run(
        SignOutCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.SignedOut({ error: res.error, ok: res.ok })
          )
        )
      ),

    RequestedToggleAnnouncement: ($) => {
      if ($.model.announcement === null || $.model.announcement.id === null) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            "Veuillez d'abord créer une annonce",
            'error'
          )
        );
      }

      return $.evolve({ announcementToggling: true }).run(
        ToggleAnnouncementCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.AnnouncementToggled({
              announcement: res.announcement,
              error: res.error,
              ok: res.ok,
            })
          )
        )
      );
    },

    RequestedToggleMenu: ($, { type }) =>
      $.evolve({ menuBusyType: type }).run(
        ToggleMenuCommand.make({ type }).pipe(
          Command.map((res) =>
            AdminMessage.MenuToggled({
              error: res.error,
              menus: res.menus === null ? null : [...res.menus],
              ok: res.ok,
            })
          )
        )
      ),

    RequestedUnblockPeriod: ($, { period }) =>
      $.evolve({ confirmUnblockPeriod: period }),

    RequestedUploadMenu: ($, { isActive, type }) =>
      $.evolve({ menuBusyType: type }).run(
        PickAndUploadMenuPdfCommand.make({ isActive, type }).pipe(
          Command.map((res) =>
            AdminMessage.MenuUploaded({
              cancelled: res.cancelled,
              error: res.error,
              menus: res.menus === null ? null : [...res.menus],
              ok: res.ok,
            })
          )
        )
      ),

    SelectedGiftCardPreset: ($, { preset }) => {
      if ($.model.todayIso.length === 0) {
        return $.model;
      }

      const nextRange = resolvePeriodPreset(preset, $.model.todayIso);
      const nextCompareYear =
        $.model.giftCardFrom.length > 0 &&
        yearOfIso(nextRange.from) !== yearOfIso($.model.giftCardFrom)
          ? defaultCompareYear(nextRange.from)
          : $.model.giftCardCompareYear;

      return $.evolve({
        giftCardCompareYear: nextCompareYear,
        giftCardError: null,
        giftCardFrom: nextRange.from,
        giftCardHoverIndex: null,
        giftCardLoading: true,
        giftCardRangeError: null,
        giftCardTo: nextRange.to,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          nextRange.from,
          nextRange.to,
          nextCompareYear
        )
      );
    },

    SelectedProperty: ($, { propertyId }) => {
      const loadCommand = makeRouteLoadCommand(
        $.model.route,
        propertyId,
        $.model.bookingsPage,
        $.model.blockedFilterFrom,
        $.model.blockedFilterTo,
        {
          compareYear: $.model.giftCardCompareYear,
          from: $.model.giftCardFrom,
          to: $.model.giftCardTo,
        }
      );

      const patch = {
        ...makeRouteLoadingPatch($.model, $.model.route, propertyId),
        activePropertyId: propertyId,
        mobileDrawerOpen: false,
      };

      return loadCommand !== null
        ? $.evolve(patch).run(loadCommand)
        : $.evolve(patch);
    },

    SessionLoaded: ($, { todayIso, user }) => {
      const filterFrom =
        $.model.blockedFilterFrom.length > 0
          ? $.model.blockedFilterFrom
          : todayIso;

      const defaultRange = resolvePeriodPreset('mtd', todayIso);
      const giftCardFrom =
        $.model.giftCardFrom.length > 0
          ? $.model.giftCardFrom
          : defaultRange.from;
      const giftCardTo =
        $.model.giftCardTo.length > 0 ? $.model.giftCardTo : defaultRange.to;
      const giftCardCompareYear =
        $.model.giftCardFrom.length > 0
          ? $.model.giftCardCompareYear
          : defaultCompareYear(defaultRange.from);

      if (user === null) {
        return $.evolve({
          authStatus: 'unauthenticated',
          blockedFilterFrom: filterFrom,
          giftCardCompareYear,
          giftCardFrom,
          giftCardTo,
          todayIso,
          user: null,
        });
      }

      const loadCommand = makeRouteLoadCommand(
        $.model.route,
        $.model.activePropertyId,
        $.model.bookingsPage,
        filterFrom,
        $.model.blockedFilterTo,
        {
          compareYear: giftCardCompareYear,
          from: giftCardFrom,
          to: giftCardTo,
        }
      );

      const patch = {
        ...makeRouteLoadingPatch(
          $.model,
          $.model.route,
          $.model.activePropertyId
        ),
        authStatus: 'authenticated' as const,
        blockedFilterFrom: filterFrom,
        giftCardCompareYear,
        giftCardFrom,
        giftCardTo,
        todayIso,
        user,
      };

      return loadCommand !== null
        ? $.evolve(patch).run(loadCommand)
        : $.evolve(patch);
    },

    SignedOut: ($, { error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (!ok) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            error ?? 'Erreur lors de la déconnexion',
            'error'
          )
        );
      }

      return $.set({
        ...makeInitialModel($.model.route),
        authStatus: 'unauthenticated',
        blockedFilterFrom: $.model.todayIso,
        nextToastSeq: $.model.nextToastSeq,
        todayIso: $.model.todayIso,
      }).run(AdminNavigation.Home.push().pipe(Command.asNoop));
    },

    SingleDateBlocked: ($, { blockedDates, error, ok }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return $.evolve({
        blockedDates:
          blockedDates === null ? $.model.blockedDates : [...blockedDates],
        blockingSingle: false,
        singleDate: ok ? '' : $.model.singleDate,
        singleReason: ok ? '' : $.model.singleReason,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          ok ? 'Date bloquée' : (error ?? 'Erreur lors du blocage'),
          ok ? 'success' : 'error'
        ),
      });
    },
  },

  view: (h, model) => {
    const authFailed =
      model.route._tag === 'Home' && model.route.search.error === 'auth_failed';

    const toasts = AdminToastStack(h, model.toasts, (id) =>
      AdminMessage.DismissedToast({ id })
    );

    if (model.authStatus !== 'authenticated' || model.user === null) {
      return h.div.children(
        LoginView(h, {
          authFailed,
          isLoading: model.authStatus === 'checking',
          onSignInWithGoogle: AdminMessage.RequestedGoogleSignIn(),
          onSignInWithPasskey: AdminMessage.RequestedPasskeySignIn(),
          passkeyState: model.passkeyState,
        }),
        toasts
      );
    }

    const activeUser = model.user;

    const routeContent = AdminRoute.match(model.route, {
      Announcement: () =>
        AnnouncementView(h, {
          announcement: model.announcement,
          contentDraft: model.announcementContentDraft,
          error: model.announcementError,
          isActiveDraft: model.announcementIsActiveDraft,
          loading: model.announcementLoading,
          onChangeContent: (value) =>
            AdminMessage.ChangedAnnouncementContent({ value }),
          onChangeTitle: (value) =>
            AdminMessage.ChangedAnnouncementTitle({ value }),
          onInsertSnippet: (snippet) =>
            AdminMessage.InsertedAnnouncementSnippet({ snippet }),
          onRetry: AdminMessage.RequestedRetryAnnouncement(),
          onSave: AdminMessage.RequestedSaveAnnouncement(),
          onToggleActive: AdminMessage.RequestedToggleAnnouncement(),
          saving: model.announcementSaving,
          titleDraft: model.announcementTitleDraft,
          toggling: model.announcementToggling,
        }),
      Availability: () =>
        AvailabilityView(h, {
          blockedDates: model.blockedDates,
          blockingRange: model.blockingRange,
          blockingSingle: model.blockingSingle,
          confirmUnblock: model.confirmUnblockPeriod,
          error: model.blockedDatesError,
          filterFrom: model.blockedFilterFrom,
          filterTo: model.blockedFilterTo,
          loading: model.blockedDatesLoading,
          onBlockRange: AdminMessage.RequestedBlockRange(),
          onBlockSingle: AdminMessage.RequestedBlockSingle(),
          onCancelUnblock: AdminMessage.CancelledUnblockPeriod(),
          onChangeFilterFrom: (value) =>
            AdminMessage.ChangedBlockedFilterFrom({ value }),
          onChangeFilterTo: (value) =>
            AdminMessage.ChangedBlockedFilterTo({ value }),
          onChangeRangeFrom: (value) =>
            AdminMessage.ChangedRangeFrom({ value }),
          onChangeRangeReason: (value) =>
            AdminMessage.ChangedRangeReason({ value }),
          onChangeRangeTo: (value) => AdminMessage.ChangedRangeTo({ value }),
          onChangeSingleDate: (value) =>
            AdminMessage.ChangedSingleDate({ value }),
          onChangeSingleReason: (value) =>
            AdminMessage.ChangedSingleReason({ value }),
          onConfirmUnblock: AdminMessage.ConfirmedUnblockPeriod(),
          onRequestUnblock: (period) =>
            AdminMessage.RequestedUnblockPeriod({ period }),
          onRetry: AdminMessage.RequestedRetryBlockedDates(),
          rangeFrom: model.rangeFrom,
          rangeReason: model.rangeReason,
          rangeTo: model.rangeTo,
          singleDate: model.singleDate,
          singleReason: model.singleReason,
          todayIso: model.todayIso,
          unblocking: model.unblocking,
        }),
      Bookings: () =>
        BookingsView(h, {
          arrivalDateFilter: model.bookingArrivalFilter,
          bookings: model.bookings,
          categoryFilter: model.bookingCategoryFilter,
          createdDateFilter: model.bookingCreatedFilter,
          error: model.bookingsError,
          exporting: model.bookingsExporting,
          loading: model.bookingsLoading,
          onChangeArrivalDateFilter: (value) =>
            AdminMessage.ChangedBookingArrivalFilter({ value }),
          onChangeCategoryFilter: (value) =>
            AdminMessage.ChangedBookingCategoryFilter({ value }),
          onChangeCreatedDateFilter: (value) =>
            AdminMessage.ChangedBookingCreatedFilter({ value }),
          onCopyCell: (text) => AdminMessage.CopiedCellText({ text }),
          onExportCsv: AdminMessage.RequestedExportBookingsCsv(),
          onNextPage: AdminMessage.NavigatedNextBookingsPage(),
          onPrevPage: AdminMessage.NavigatedPrevBookingsPage(),
          onRetry: AdminMessage.RequestedRetryBookings(),
          page: model.bookingsPage,
          total: model.bookingsTotal,
        }),
      GiftCards: () =>
        GiftCardsView(h, {
          activeHoverIndex: model.giftCardHoverIndex,
          analytics: model.giftCardAnalytics,
          chartMode: model.giftCardChartMode,
          compareYear: model.giftCardCompareYear,
          error: model.giftCardError,
          from: model.giftCardFrom,
          loading: model.giftCardLoading,
          onChangeChartMode: (mode) =>
            AdminMessage.ChangedGiftCardChartMode({ mode }),
          onChangeCompareYear: (year) =>
            AdminMessage.ChangedGiftCardCompareYear({ year }),
          onChangeFrom: (value) => AdminMessage.ChangedGiftCardFrom({ value }),
          onChangeTo: (value) => AdminMessage.ChangedGiftCardTo({ value }),
          onHoverChartIndex: (index) =>
            AdminMessage.HoveredGiftCardChartIndex({ index }),
          onRetry: AdminMessage.RequestedRetryGiftCards(),
          onSelectPreset: (preset) =>
            AdminMessage.SelectedGiftCardPreset({ preset }),
          rangeError: model.giftCardRangeError,
          to: model.giftCardTo,
          todayIso: model.todayIso,
        }),
      Home: () =>
        HomeView(h, {
          onNavigateSection: (section) =>
            AdminMessage.NavigatedSection({ section }),
          onRegisterPasskey: AdminMessage.RequestedRegisterPasskey(),
          passkeyState: model.passkeyState,
          user: activeUser,
        }),
      Menus: () =>
        MenusView(h, {
          busyType: model.menuBusyType,
          confirmDeleteType: model.confirmDeleteMenuType,
          error: model.menusError,
          loading: model.menusLoading,
          menus: model.menus,
          onCancelDelete: AdminMessage.CancelledDeleteMenu(),
          onConfirmDelete: AdminMessage.ConfirmedDeleteMenu(),
          onRequestDelete: (type) => AdminMessage.RequestedDeleteMenu({ type }),
          onRetry: AdminMessage.RequestedRetryMenus(),
          onToggle: (type) => AdminMessage.RequestedToggleMenu({ type }),
          onUpload: (type, isActive) =>
            AdminMessage.RequestedUploadMenu({ isActive, type }),
        }),
      NotFound: () =>
        HomeView(h, {
          onNavigateSection: (section) =>
            AdminMessage.NavigatedSection({ section }),
          onRegisterPasskey: AdminMessage.RequestedRegisterPasskey(),
          passkeyState: model.passkeyState,
          user: activeUser,
        }),
    });

    return h.div.children(
      ShellView(h, {
        activePropertyId: model.activePropertyId,
        activeRoute: model.route,
        content: routeContent,
        mobileDrawerOpen: model.mobileDrawerOpen,
        onCloseMobileDrawer: AdminMessage.ClosedMobileDrawer(),
        onNavigateHome: AdminMessage.NavigatedHome(),
        onNavigateSection: (section) =>
          AdminMessage.NavigatedSection({ section }),
        onOpenMobileDrawer: AdminMessage.OpenedMobileDrawer(),
        onSelectProperty: (propertyId) =>
          AdminMessage.SelectedProperty({ propertyId }),
        onSignOut: AdminMessage.RequestedSignOut(),
        user: activeUser,
      }),
      toasts
    );
  },
});
