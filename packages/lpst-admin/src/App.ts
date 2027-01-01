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
import type {
  Menu,
  MenuType,
  PropertyId,
  ToastItem,
  ToastTone,
} from './domain/models.ts';
import {
  countIsoDays,
  defaultCompareYear,
  isValidAnalyticsRange,
  MAX_ANALYTICS_RANGE_DAYS,
  resolvePeriodPreset,
  yearOfIso,
} from './lib/gift-card-analytics.ts';
import { AdminRoute } from './routes.ts';
import { AdminToastStack } from './ui/Primitives.ts';
import {
  AnnouncementView,
  FORMAT_SNIPPETS,
  parsePreviewBlocks,
} from './views/AnnouncementView.ts';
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
    unauthorized: Schema.Boolean,
  },
  AnnouncementSaved: {
    announcement: Schema.NullOr(AnnouncementSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    unauthorized: Schema.Boolean,
  },
  AnnouncementToggled: {
    announcement: Schema.NullOr(AnnouncementSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    unauthorized: Schema.Boolean,
  },
  BlockedDatesLoaded: {
    blockedDates: Schema.Array(BlockedDateSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    requestId: Schema.Finite,
    unauthorized: Schema.Boolean,
  },
  BookingsCsvExported: {
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    unauthorized: Schema.Boolean,
  },
  BookingsLoaded: {
    data: Schema.NullOr(BookingListResponseSchema),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    requestId: Schema.Finite,
    unauthorized: Schema.Boolean,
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
    requestId: Schema.Finite,
    unauthorized: Schema.Boolean,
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
    type: MenuTypeSchema,
    unauthorized: Schema.Boolean,
  },
  MenuToggled: {
    error: Schema.NullOr(Schema.String),
    menus: Schema.NullOr(Schema.Array(MenuSchema)),
    ok: Schema.Boolean,
    type: MenuTypeSchema,
    unauthorized: Schema.Boolean,
    updatedMenu: Schema.NullOr(MenuSchema),
  },
  MenuUploaded: {
    cancelled: Schema.Boolean,
    error: Schema.NullOr(Schema.String),
    menus: Schema.NullOr(Schema.Array(MenuSchema)),
    ok: Schema.Boolean,
    type: MenuTypeSchema,
    unauthorized: Schema.Boolean,
    updatedMenu: Schema.NullOr(MenuSchema),
  },
  MenusLoaded: {
    error: Schema.NullOr(Schema.String),
    menus: Schema.Array(MenuSchema),
    ok: Schema.Boolean,
    unauthorized: Schema.Boolean,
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
    unauthorized: Schema.Boolean,
  },
  RangeBlocked: {
    blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
    count: Schema.Finite,
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    unauthorized: Schema.Boolean,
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
    unauthorized: Schema.Boolean,
  },
  SingleDateBlocked: {
    blockedDates: Schema.NullOr(Schema.Array(BlockedDateSchema)),
    error: Schema.NullOr(Schema.String),
    ok: Schema.Boolean,
    unauthorized: Schema.Boolean,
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
  blockedDatesRequestSeq: Schema.Finite,
  blockedFilterError: Schema.NullOr(Schema.String),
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
  bookingsRequestSeq: Schema.Finite,
  bookingsTotal: Schema.Finite,
  busyMenuTypes: Schema.Array(MenuTypeSchema),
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
  giftCardRequestSeq: Schema.Finite,
  giftCardTo: Schema.String,
  googleSigningIn: Schema.Boolean,
  menus: Schema.Array(MenuSchema),
  menusError: Schema.NullOr(Schema.String),
  menusLoading: Schema.Boolean,
  mobileDrawerOpen: Schema.Boolean,
  nextToastSeq: Schema.Finite,
  passkeySigningIn: Schema.Boolean,
  passkeyState: Schema.Literals(['idle', 'added', 'failed']),
  rangeFrom: Schema.String,
  rangeReason: Schema.String,
  rangeTo: Schema.String,
  registeringPasskey: Schema.Boolean,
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
        unauthorized: res.unauthorized,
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
        unauthorized: res.unauthorized,
      })
    )
  );

const makeLoadBookingsCommand = (pageNumber: number, requestId: number) =>
  LoadBookingsCommand.make({
    pageNumber,
    pageSize: BOOKINGS_PAGE_SIZE,
  }).pipe(
    Command.map((res) =>
      AdminMessage.BookingsLoaded({
        data: res.data,
        error: res.error,
        ok: res.ok,
        requestId,
        unauthorized: res.unauthorized,
      })
    )
  );

const makeLoadBlockedDatesCommand = (
  from: string,
  to: string,
  requestId: number
) =>
  LoadBlockedDatesCommand.make({ from, to }).pipe(
    Command.map((res) =>
      AdminMessage.BlockedDatesLoaded({
        blockedDates: [...res.blockedDates],
        error: res.error,
        ok: res.ok,
        requestId,
        unauthorized: res.unauthorized,
      })
    )
  );

const makeLoadGiftCardAnalyticsCommand = (
  from: string,
  to: string,
  compareYear: number,
  requestId: number
) =>
  LoadGiftCardAnalyticsCommand.make({ compareYear, from, to }).pipe(
    Command.map((res) =>
      AdminMessage.GiftCardAnalyticsLoaded({
        data: res.data,
        error: res.error,
        ok: res.ok,
        requestId,
        unauthorized: res.unauthorized,
      })
    )
  );

interface GiftCardLoadState {
  readonly compareYear: number;
  readonly from: string;
  readonly to: string;
}

const hasValidBlockedFilter = (from: string, to: string): boolean =>
  from.length === 0 || to.length === 0 || from <= to;

interface GiftCardDefaultDates {
  readonly giftCardCompareYear: number;
  readonly giftCardFrom: string;
  readonly giftCardTo: string;
}

const defaultGiftCardDates = (todayIso: string): GiftCardDefaultDates => {
  if (todayIso.length === 0) {
    return {
      giftCardCompareYear: 2025,
      giftCardFrom: '',
      giftCardTo: '',
    };
  }

  const defaultRange = resolvePeriodPreset('mtd', todayIso);

  return {
    giftCardCompareYear: defaultCompareYear(defaultRange.from),
    giftCardFrom: defaultRange.from,
    giftCardTo: defaultRange.to,
  };
};

const addBusyMenu = (
  busyTypes: readonly MenuType[],
  type: MenuType
): readonly MenuType[] =>
  busyTypes.includes(type) ? busyTypes : [...busyTypes, type];

const removeBusyMenu = (
  busyTypes: readonly MenuType[],
  type: MenuType
): readonly MenuType[] => busyTypes.filter((entry) => entry !== type);

const applyUpdatedMenu = (
  menus: readonly Menu[],
  updated: Menu
): readonly Menu[] =>
  menus.map((entry) => (entry.type === updated.type ? updated : entry));

const clearDeletedMenu = (
  menus: readonly Menu[],
  type: MenuType
): readonly Menu[] =>
  menus.map((entry) =>
    entry.type === type
      ? {
          ...entry,
          createdAt: null,
          id: null,
          isActive: false,
          pdfUrl: null,
          updatedAt: null,
        }
      : entry
  );

const makeRouteLoadCommand = (
  route: AdminRoute,
  propertyId: PropertyId,
  bookingsPage: number,
  blockedFilterFrom: string,
  blockedFilterTo: string,
  giftCards: GiftCardLoadState,
  seq: {
    readonly blockedDatesRequestId: number;
    readonly bookingsRequestId: number;
    readonly giftCardRequestId: number;
  }
) => {
  if (propertyId !== 'lpst') {
    return null;
  }

  return AdminRoute.match(route, {
    Announcement: () => makeLoadAnnouncementCommand(),
    Availability: () =>
      hasValidBlockedFilter(blockedFilterFrom, blockedFilterTo)
        ? makeLoadBlockedDatesCommand(
            blockedFilterFrom,
            blockedFilterTo,
            seq.blockedDatesRequestId
          )
        : null,
    Bookings: () =>
      makeLoadBookingsCommand(bookingsPage, seq.bookingsRequestId),
    GiftCards: () =>
      giftCards.from.length > 0 &&
      giftCards.to.length > 0 &&
      isValidAnalyticsRange(giftCards.from, giftCards.to)
        ? makeLoadGiftCardAnalyticsCommand(
            giftCards.from,
            giftCards.to,
            giftCards.compareYear,
            seq.giftCardRequestId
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
  propertyId: PropertyId,
  willLoad: boolean
) => {
  const isLpst = propertyId === 'lpst';
  const announcementLoading =
    route._tag === 'Announcement' && isLpst && willLoad;
  const blockedDatesLoading =
    route._tag === 'Availability' && isLpst && willLoad;
  const bookingsLoading = route._tag === 'Bookings' && isLpst && willLoad;
  const giftCardLoading = route._tag === 'GiftCards' && isLpst && willLoad;
  const menusLoading = route._tag === 'Menus' && isLpst && willLoad;

  return {
    announcementError: announcementLoading ? null : model.announcementError,
    announcementLoading,
    blockedDatesError: blockedDatesLoading ? null : model.blockedDatesError,
    blockedDatesLoading,
    blockedDatesRequestSeq: blockedDatesLoading
      ? model.blockedDatesRequestSeq + 1
      : model.blockedDatesRequestSeq,
    bookingsError: bookingsLoading ? null : model.bookingsError,
    bookingsLoading,
    bookingsRequestSeq: bookingsLoading
      ? model.bookingsRequestSeq + 1
      : model.bookingsRequestSeq,
    giftCardError: giftCardLoading ? null : model.giftCardError,
    giftCardLoading,
    giftCardRequestSeq: giftCardLoading
      ? model.giftCardRequestSeq + 1
      : model.giftCardRequestSeq,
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
  blockedDatesRequestSeq: 0,
  blockedFilterError: null,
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
  bookingsRequestSeq: 0,
  bookingsTotal: 0,
  busyMenuTypes: [],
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
  giftCardRequestSeq: 0,
  giftCardTo: '',
  googleSigningIn: false,
  menus: [],
  menusError: null,
  menusLoading: false,
  mobileDrawerOpen: false,
  nextToastSeq: 1,
  passkeySigningIn: false,
  passkeyState: 'idle',
  rangeFrom: '',
  rangeReason: '',
  rangeTo: '',
  registeringPasskey: false,
  route,
  singleDate: '',
  singleReason: '',
  todayIso: '',
  toasts: [],
  unblocking: false,
  user: null,
});

const resetForExpiredSession = (model: AdminModel): AdminModel => ({
  ...makeInitialModel(model.route),
  ...defaultGiftCardDates(model.todayIso),
  ...appendToast(
    [],
    model.nextToastSeq,
    'Votre session a expiré. Veuillez vous reconnecter.',
    'error'
  ),
  authStatus: 'unauthenticated',
  blockedFilterFrom: model.todayIso,
  todayIso: model.todayIso,
});

const GIFT_CARD_RANGE_ORDER_ERROR =
  'La date de début doit précéder ou égaler la date de fin.';

const GIFT_CARD_RANGE_TOO_LONG_ERROR = `La période sélectionnée est trop longue (maximum ${String(MAX_ANALYTICS_RANGE_DAYS)} jours).`;

const GIFT_CARD_RANGE_INVALID_ERROR = 'La période sélectionnée est invalide.';

const BLOCKED_FILTER_ORDER_ERROR =
  'La date de début doit précéder ou égaler la date de fin.';

export const AdminApp = Html.component({
  message: AdminMessage,
  model: AdminModelSchema,
  name: 'LpstAdminApp',
  props: Schema.Struct({ route: AdminRoute }),
}).make({
  head: ({ model }) => {
    const isAuthenticated =
      model.authStatus === 'authenticated' && model.user !== null;
    const titlePrefix = isAuthenticated
      ? pageTitleOfRoute(model.route)
      : 'Administration';

    return [
      Head.title(`${titlePrefix} — Le Petit Saint Thomas`),
      HtmlHead.lang('fr'),
    ];
  },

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
    AnnouncementLoaded: ($, { announcement, error, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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

    AnnouncementSaved: ($, { announcement, error, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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

    AnnouncementToggled: ($, { announcement, error, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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

    BlockedDatesLoaded: (
      $,
      { blockedDates, error, ok, requestId, unauthorized }
    ) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
      }

      if (requestId !== $.model.blockedDatesRequestSeq) {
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

    BookingsCsvExported: ($, { error, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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

    BookingsLoaded: ($, { data, error, ok, requestId, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
      }

      if (requestId !== $.model.bookingsRequestSeq) {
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

    CancelledDeleteMenu: ($) => {
      const target = $.model.confirmDeleteMenuType;

      if (target !== null && $.model.busyMenuTypes.includes(target)) {
        return $.model;
      }

      return $.evolve({ confirmDeleteMenuType: null });
    },

    CancelledUnblockPeriod: ($) =>
      $.model.unblocking ? $.model : $.evolve({ confirmUnblockPeriod: null }),

    ChangedAnnouncementContent: ($, { value }) =>
      $.evolve({ announcementContentDraft: value }),

    ChangedAnnouncementTitle: ($, { value }) =>
      $.evolve({ announcementTitleDraft: value }),

    ChangedBlockedFilterFrom: ($, { value }) => {
      const nextRequestId = $.model.blockedDatesRequestSeq + 1;

      if (!hasValidBlockedFilter(value, $.model.blockedFilterTo)) {
        return $.evolve({
          blockedDatesError: null,
          blockedDatesLoading: false,
          blockedDatesRequestSeq: nextRequestId,
          blockedFilterError: BLOCKED_FILTER_ORDER_ERROR,
          blockedFilterFrom: value,
        });
      }

      return $.evolve({
        blockedDatesError: null,
        blockedDatesLoading: true,
        blockedDatesRequestSeq: nextRequestId,
        blockedFilterError: null,
        blockedFilterFrom: value,
      }).run(
        makeLoadBlockedDatesCommand(
          value,
          $.model.blockedFilterTo,
          nextRequestId
        )
      );
    },

    ChangedBlockedFilterTo: ($, { value }) => {
      const nextRequestId = $.model.blockedDatesRequestSeq + 1;

      if (!hasValidBlockedFilter($.model.blockedFilterFrom, value)) {
        return $.evolve({
          blockedDatesError: null,
          blockedDatesLoading: false,
          blockedDatesRequestSeq: nextRequestId,
          blockedFilterError: BLOCKED_FILTER_ORDER_ERROR,
          blockedFilterTo: value,
        });
      }

      return $.evolve({
        blockedDatesError: null,
        blockedDatesLoading: true,
        blockedDatesRequestSeq: nextRequestId,
        blockedFilterError: null,
        blockedFilterTo: value,
      }).run(
        makeLoadBlockedDatesCommand(
          $.model.blockedFilterFrom,
          value,
          nextRequestId
        )
      );
    },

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

      const nextRequestId = $.model.giftCardRequestSeq + 1;

      return $.evolve({
        giftCardCompareYear: year,
        giftCardError: null,
        giftCardHoverIndex: null,
        giftCardLoading: true,
        giftCardRequestSeq: nextRequestId,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          $.model.giftCardFrom,
          $.model.giftCardTo,
          year,
          nextRequestId
        )
      );
    },

    ChangedGiftCardFrom: ($, { value }) => {
      const nextTo = $.model.giftCardTo;
      const nextRequestId = $.model.giftCardRequestSeq + 1;

      if (value.length === 0 || nextTo.length === 0) {
        return $.evolve({
          giftCardFrom: value,
          giftCardLoading: false,
          giftCardRangeError: null,
          giftCardRequestSeq: nextRequestId,
        });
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
          giftCardLoading: false,
          giftCardRangeError: GIFT_CARD_RANGE_ORDER_ERROR,
          giftCardRequestSeq: nextRequestId,
        });
      }

      if (!isValidAnalyticsRange(value, nextTo)) {
        const rangeError =
          countIsoDays(value, nextTo) > MAX_ANALYTICS_RANGE_DAYS
            ? GIFT_CARD_RANGE_TOO_LONG_ERROR
            : GIFT_CARD_RANGE_INVALID_ERROR;

        return $.evolve({
          giftCardCompareYear: nextCompareYear,
          giftCardFrom: value,
          giftCardLoading: false,
          giftCardRangeError: rangeError,
          giftCardRequestSeq: nextRequestId,
        });
      }

      return $.evolve({
        giftCardCompareYear: nextCompareYear,
        giftCardError: null,
        giftCardFrom: value,
        giftCardHoverIndex: null,
        giftCardLoading: true,
        giftCardRangeError: null,
        giftCardRequestSeq: nextRequestId,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          value,
          nextTo,
          nextCompareYear,
          nextRequestId
        )
      );
    },

    ChangedGiftCardTo: ($, { value }) => {
      const nextFrom = $.model.giftCardFrom;
      const nextRequestId = $.model.giftCardRequestSeq + 1;

      if (nextFrom.length === 0 || value.length === 0) {
        return $.evolve({
          giftCardLoading: false,
          giftCardRangeError: null,
          giftCardRequestSeq: nextRequestId,
          giftCardTo: value,
        });
      }

      if (nextFrom > value) {
        return $.evolve({
          giftCardLoading: false,
          giftCardRangeError: GIFT_CARD_RANGE_ORDER_ERROR,
          giftCardRequestSeq: nextRequestId,
          giftCardTo: value,
        });
      }

      if (!isValidAnalyticsRange(nextFrom, value)) {
        const rangeError =
          countIsoDays(nextFrom, value) > MAX_ANALYTICS_RANGE_DAYS
            ? GIFT_CARD_RANGE_TOO_LONG_ERROR
            : GIFT_CARD_RANGE_INVALID_ERROR;

        return $.evolve({
          giftCardLoading: false,
          giftCardRangeError: rangeError,
          giftCardRequestSeq: nextRequestId,
          giftCardTo: value,
        });
      }

      return $.evolve({
        giftCardError: null,
        giftCardHoverIndex: null,
        giftCardLoading: true,
        giftCardRangeError: null,
        giftCardRequestSeq: nextRequestId,
        giftCardTo: value,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          nextFrom,
          value,
          $.model.giftCardCompareYear,
          nextRequestId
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
        },
        {
          blockedDatesRequestId: $.model.blockedDatesRequestSeq + 1,
          bookingsRequestId: $.model.bookingsRequestSeq + 1,
          giftCardRequestId: $.model.giftCardRequestSeq + 1,
        }
      );

      const loadingPatch = {
        ...makeRouteLoadingPatch(
          $.model,
          route,
          $.model.activePropertyId,
          loadCommand !== null
        ),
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

      if (target === null || $.model.busyMenuTypes.includes(target)) {
        return $.model;
      }

      return $.evolve({
        busyMenuTypes: addBusyMenu($.model.busyMenuTypes, target),
      }).run(
        DeleteMenuCommand.make({ type: target }).pipe(
          Command.map((res) =>
            AdminMessage.MenuDeleted({
              error: res.error,
              menus: res.menus === null ? null : [...res.menus],
              ok: res.ok,
              type: target,
              unauthorized: res.unauthorized,
            })
          )
        )
      );
    },

    ConfirmedUnblockPeriod: ($) => {
      const period = $.model.confirmUnblockPeriod;

      if (period === null || $.model.unblocking) {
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
              unauthorized: res.unauthorized,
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
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      return $.evolve(
        appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          ok ? 'Copié' : 'Impossible de copier dans le presse-papiers',
          ok ? 'success' : 'error'
        )
      );
    },

    DismissedToast: ($, { id }) =>
      $.evolve({
        toasts: $.model.toasts.filter((toast) => toast.id !== id),
      }),

    GiftCardAnalyticsLoaded: (
      $,
      { data, error, ok, requestId, unauthorized }
    ) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
      }

      if (requestId !== $.model.giftCardRequestSeq) {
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
      if ($.model.authStatus === 'authenticated') {
        return $.model;
      }

      if (ok) {
        return $.evolve({ googleSigningIn: false });
      }

      return $.evolve({
        googleSigningIn: false,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          error ?? 'Connexion Google indisponible',
          'error'
        ),
      });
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

    MenuDeleted: ($, { error, menus, ok, type, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
      }

      let nextMenus = $.model.menus;

      if (menus !== null) {
        nextMenus = [...menus];
      } else if (ok) {
        nextMenus = clearDeletedMenu($.model.menus, type);
      }

      return $.evolve({
        busyMenuTypes: removeBusyMenu($.model.busyMenuTypes, type),
        confirmDeleteMenuType:
          $.model.confirmDeleteMenuType === type
            ? null
            : $.model.confirmDeleteMenuType,
        menus: nextMenus,
        ...appendToast(
          $.model.toasts,
          $.model.nextToastSeq,
          ok ? 'Menu supprimé' : (error ?? 'Erreur lors de la suppression'),
          ok ? 'success' : 'error'
        ),
      });
    },

    MenuToggled: ($, { error, menus, ok, type, unauthorized, updatedMenu }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
      }

      let nextMenus = $.model.menus;

      if (menus !== null) {
        nextMenus = [...menus];
      } else if (ok && updatedMenu !== null) {
        nextMenus = applyUpdatedMenu($.model.menus, updatedMenu);
      }

      return $.evolve({
        busyMenuTypes: removeBusyMenu($.model.busyMenuTypes, type),
        menus: nextMenus,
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

    MenuUploaded: (
      $,
      { cancelled, error, menus, ok, type, unauthorized, updatedMenu }
    ) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
      }

      const nextBusyTypes = removeBusyMenu($.model.busyMenuTypes, type);

      if (cancelled) {
        return $.evolve({ busyMenuTypes: nextBusyTypes });
      }

      let nextMenus = $.model.menus;

      if (menus !== null) {
        nextMenus = [...menus];
      } else if (ok && updatedMenu !== null) {
        nextMenus = applyUpdatedMenu($.model.menus, updatedMenu);
      }

      return $.evolve({
        busyMenuTypes: nextBusyTypes,
        menus: nextMenus,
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

    MenusLoaded: ($, { error, menus, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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

      const nextRequestId = $.model.bookingsRequestSeq + 1;

      return $.evolve({
        bookingsError: null,
        bookingsLoading: true,
        bookingsPage: nextPage,
        bookingsRequestSeq: nextRequestId,
      }).run(makeLoadBookingsCommand(nextPage, nextRequestId));
    },

    NavigatedPrevBookingsPage: ($) => {
      const prevPage = Math.max(1, $.model.bookingsPage - 1);

      if (prevPage === $.model.bookingsPage) {
        return $.model;
      }

      const nextRequestId = $.model.bookingsRequestSeq + 1;

      return $.evolve({
        bookingsError: null,
        bookingsLoading: true,
        bookingsPage: prevPage,
        bookingsRequestSeq: nextRequestId,
      }).run(makeLoadBookingsCommand(prevPage, nextRequestId));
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
        registeringPasskey: false,
      });
    },

    PasskeySignInCompleted: ($, { ok, user }) => {
      if ($.model.authStatus === 'authenticated') {
        return $.model;
      }

      if (!ok || user === null) {
        return $.evolve({
          passkeySigningIn: false,
          passkeyState: 'failed',
        });
      }

      const fallbackGiftCards = defaultGiftCardDates($.model.todayIso);
      const giftCardFrom =
        $.model.giftCardFrom.length > 0
          ? $.model.giftCardFrom
          : fallbackGiftCards.giftCardFrom;
      const giftCardTo =
        $.model.giftCardTo.length > 0
          ? $.model.giftCardTo
          : fallbackGiftCards.giftCardTo;
      const giftCardCompareYear =
        $.model.giftCardFrom.length > 0
          ? $.model.giftCardCompareYear
          : fallbackGiftCards.giftCardCompareYear;
      const blockedFilterFrom =
        $.model.blockedFilterFrom.length > 0
          ? $.model.blockedFilterFrom
          : $.model.todayIso;

      const loadCommand = makeRouteLoadCommand(
        $.model.route,
        $.model.activePropertyId,
        $.model.bookingsPage,
        blockedFilterFrom,
        $.model.blockedFilterTo,
        {
          compareYear: giftCardCompareYear,
          from: giftCardFrom,
          to: giftCardTo,
        },
        {
          blockedDatesRequestId: $.model.blockedDatesRequestSeq + 1,
          bookingsRequestId: $.model.bookingsRequestSeq + 1,
          giftCardRequestId: $.model.giftCardRequestSeq + 1,
        }
      );

      const patch = {
        ...makeRouteLoadingPatch(
          $.model,
          $.model.route,
          $.model.activePropertyId,
          loadCommand !== null
        ),
        authStatus: 'authenticated' as const,
        blockedFilterFrom,
        giftCardCompareYear,
        giftCardFrom,
        giftCardTo,
        passkeySigningIn: false,
        passkeyState: 'idle' as const,
        user,
      };

      return loadCommand !== null
        ? $.evolve(patch).run(loadCommand)
        : $.evolve(patch);
    },

    PeriodUnblocked: (
      $,
      { blockedDates, error, isPeriod, ok, unauthorized }
    ) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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

    RangeBlocked: ($, { blockedDates, count, error, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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

      if (
        countIsoDays($.model.rangeFrom, $.model.rangeTo) >
        MAX_ANALYTICS_RANGE_DAYS
      ) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            `La période ne doit pas dépasser ${String(MAX_ANALYTICS_RANGE_DAYS)} jours`,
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
              unauthorized: res.unauthorized,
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
              unauthorized: res.unauthorized,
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
            AdminMessage.BookingsCsvExported({
              error: res.error,
              ok: res.ok,
              unauthorized: res.unauthorized,
            })
          )
        )
      ),

    RequestedGoogleSignIn: ($) => {
      if ($.model.googleSigningIn || $.model.passkeySigningIn) {
        return $.model;
      }

      return $.evolve({ googleSigningIn: true, passkeyState: 'idle' }).run(
        SignInWithGoogleCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.GoogleSignInResult({ error: res.error, ok: res.ok })
          )
        )
      );
    },

    RequestedPasskeySignIn: ($) => {
      if ($.model.googleSigningIn || $.model.passkeySigningIn) {
        return $.model;
      }

      return $.evolve({ passkeySigningIn: true, passkeyState: 'idle' }).run(
        SignInWithPasskeyCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.PasskeySignInCompleted({ ok: res.ok, user: res.user })
          )
        )
      );
    },

    RequestedRegisterPasskey: ($) => {
      if ($.model.registeringPasskey) {
        return $.model;
      }

      return $.evolve({ passkeyState: 'idle', registeringPasskey: true }).run(
        RegisterPasskeyCommand.make({}).pipe(
          Command.map((res) => AdminMessage.PasskeyRegistered({ ok: res.ok }))
        )
      );
    },

    RequestedRetryAnnouncement: ($) =>
      $.evolve({ announcementError: null, announcementLoading: true }).run(
        makeLoadAnnouncementCommand()
      ),

    RequestedRetryBlockedDates: ($) => {
      if (
        !hasValidBlockedFilter(
          $.model.blockedFilterFrom,
          $.model.blockedFilterTo
        )
      ) {
        return $.evolve({ blockedFilterError: BLOCKED_FILTER_ORDER_ERROR });
      }

      const nextRequestId = $.model.blockedDatesRequestSeq + 1;

      return $.evolve({
        blockedDatesError: null,
        blockedDatesLoading: true,
        blockedDatesRequestSeq: nextRequestId,
        blockedFilterError: null,
      }).run(
        makeLoadBlockedDatesCommand(
          $.model.blockedFilterFrom,
          $.model.blockedFilterTo,
          nextRequestId
        )
      );
    },

    RequestedRetryBookings: ($) => {
      const nextRequestId = $.model.bookingsRequestSeq + 1;

      return $.evolve({
        bookingsError: null,
        bookingsLoading: true,
        bookingsRequestSeq: nextRequestId,
      }).run(makeLoadBookingsCommand($.model.bookingsPage, nextRequestId));
    },

    RequestedRetryGiftCards: ($) => {
      if (
        $.model.giftCardFrom.length === 0 ||
        $.model.giftCardTo.length === 0 ||
        !isValidAnalyticsRange($.model.giftCardFrom, $.model.giftCardTo)
      ) {
        return $.model;
      }

      const nextRequestId = $.model.giftCardRequestSeq + 1;

      return $.evolve({
        giftCardError: null,
        giftCardLoading: true,
        giftCardRequestSeq: nextRequestId,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          $.model.giftCardFrom,
          $.model.giftCardTo,
          $.model.giftCardCompareYear,
          nextRequestId
        )
      );
    },

    RequestedRetryMenus: ($) =>
      $.evolve({ menusError: null, menusLoading: true }).run(
        makeLoadMenusCommand()
      ),

    RequestedSaveAnnouncement: ($) => {
      const trimmedTitle = $.model.announcementTitleDraft.trim();

      if (trimmedTitle.length === 0) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'Le titre est requis',
            'error'
          )
        );
      }

      if (trimmedTitle.length > 255) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            'Le titre ne doit pas dépasser 255 caractères',
            'error'
          )
        );
      }

      const trimmedContent = $.model.announcementContentDraft.trim();

      if (
        trimmedContent.length === 0 ||
        parsePreviewBlocks(trimmedContent).length === 0
      ) {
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
          title: trimmedTitle,
        }).pipe(
          Command.map((res) =>
            AdminMessage.AnnouncementSaved({
              announcement: res.announcement,
              error: res.error,
              ok: res.ok,
              unauthorized: res.unauthorized,
            })
          )
        )
      );
    },

    RequestedSignOut: ($) =>
      $.run(
        SignOutCommand.make({}).pipe(
          Command.map((res) =>
            AdminMessage.SignedOut({
              error: res.error,
              ok: res.ok,
              unauthorized: res.unauthorized,
            })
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
              unauthorized: res.unauthorized,
            })
          )
        )
      );
    },

    RequestedToggleMenu: ($, { type }) => {
      if ($.model.busyMenuTypes.includes(type)) {
        return $.model;
      }

      return $.evolve({
        busyMenuTypes: addBusyMenu($.model.busyMenuTypes, type),
      }).run(
        ToggleMenuCommand.make({ type }).pipe(
          Command.map((res) =>
            AdminMessage.MenuToggled({
              error: res.error,
              menus: res.menus === null ? null : [...res.menus],
              ok: res.ok,
              type,
              unauthorized: res.unauthorized,
              updatedMenu: res.updatedMenu,
            })
          )
        )
      );
    },

    RequestedUnblockPeriod: ($, { period }) =>
      $.evolve({ confirmUnblockPeriod: period }),

    RequestedUploadMenu: ($, { isActive, type }) => {
      if ($.model.busyMenuTypes.includes(type)) {
        return $.model;
      }

      return $.evolve({
        busyMenuTypes: addBusyMenu($.model.busyMenuTypes, type),
      }).run(
        PickAndUploadMenuPdfCommand.make({ isActive, type }).pipe(
          Command.map((res) =>
            AdminMessage.MenuUploaded({
              cancelled: res.cancelled,
              error: res.error,
              menus: res.menus === null ? null : [...res.menus],
              ok: res.ok,
              type,
              unauthorized: res.unauthorized,
              updatedMenu: res.updatedMenu,
            })
          )
        )
      );
    },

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
      const nextRequestId = $.model.giftCardRequestSeq + 1;

      return $.evolve({
        giftCardCompareYear: nextCompareYear,
        giftCardError: null,
        giftCardFrom: nextRange.from,
        giftCardHoverIndex: null,
        giftCardLoading: true,
        giftCardRangeError: null,
        giftCardRequestSeq: nextRequestId,
        giftCardTo: nextRange.to,
      }).run(
        makeLoadGiftCardAnalyticsCommand(
          nextRange.from,
          nextRange.to,
          nextCompareYear,
          nextRequestId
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
        },
        {
          blockedDatesRequestId: $.model.blockedDatesRequestSeq + 1,
          bookingsRequestId: $.model.bookingsRequestSeq + 1,
          giftCardRequestId: $.model.giftCardRequestSeq + 1,
        }
      );

      const patch = {
        ...makeRouteLoadingPatch(
          $.model,
          $.model.route,
          propertyId,
          loadCommand !== null
        ),
        activePropertyId: propertyId,
        mobileDrawerOpen: false,
      };

      return loadCommand !== null
        ? $.evolve(patch).run(loadCommand)
        : $.evolve(patch);
    },

    SessionLoaded: ($, { error, ok, todayIso, user }) => {
      const filterFrom =
        $.model.blockedFilterFrom.length > 0
          ? $.model.blockedFilterFrom
          : todayIso;

      const defaultDates = defaultGiftCardDates(todayIso);
      const giftCardFrom =
        $.model.giftCardFrom.length > 0
          ? $.model.giftCardFrom
          : defaultDates.giftCardFrom;
      const giftCardTo =
        $.model.giftCardTo.length > 0
          ? $.model.giftCardTo
          : defaultDates.giftCardTo;
      const giftCardCompareYear =
        $.model.giftCardFrom.length > 0
          ? $.model.giftCardCompareYear
          : defaultDates.giftCardCompareYear;

      if (user === null) {
        const errorToast =
          !ok && error !== null
            ? appendToast($.model.toasts, $.model.nextToastSeq, error, 'error')
            : {};

        return $.evolve({
          ...errorToast,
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
        },
        {
          blockedDatesRequestId: $.model.blockedDatesRequestSeq + 1,
          bookingsRequestId: $.model.bookingsRequestSeq + 1,
          giftCardRequestId: $.model.giftCardRequestSeq + 1,
        }
      );

      const patch = {
        ...makeRouteLoadingPatch(
          $.model,
          $.model.route,
          $.model.activePropertyId,
          loadCommand !== null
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

    SignedOut: ($, { error, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (!ok && !unauthorized) {
        return $.evolve(
          appendToast(
            $.model.toasts,
            $.model.nextToastSeq,
            error ?? 'Erreur lors de la déconnexion',
            'error'
          )
        );
      }

      const homeRoute = AdminRoute.Home({ search: {} });

      return $.set({
        ...makeInitialModel(homeRoute),
        ...defaultGiftCardDates($.model.todayIso),
        authStatus: 'unauthenticated',
        blockedFilterFrom: $.model.todayIso,
        nextToastSeq: $.model.nextToastSeq,
        todayIso: $.model.todayIso,
      }).run(AdminNavigation.Home.push().pipe(Command.asNoop));
    },

    SingleDateBlocked: ($, { blockedDates, error, ok, unauthorized }) => {
      if ($.model.authStatus !== 'authenticated') {
        return $.model;
      }

      if (unauthorized) {
        return $.set(resetForExpiredSession($.model));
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
          googleSigningIn: model.googleSigningIn,
          isLoading: model.authStatus === 'checking',
          onSignInWithGoogle: AdminMessage.RequestedGoogleSignIn(),
          onSignInWithPasskey: AdminMessage.RequestedPasskeySignIn(),
          passkeySigningIn: model.passkeySigningIn,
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
          filterError: model.blockedFilterError,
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
          registeringPasskey: model.registeringPasskey,
          user: activeUser,
        }),
      Menus: () =>
        MenusView(h, {
          busyTypes: model.busyMenuTypes,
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
          registeringPasskey: model.registeringPasskey,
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
