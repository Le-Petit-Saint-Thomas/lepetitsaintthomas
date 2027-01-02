import { describe, expect, test } from 'bun:test';

import * as Cause from 'effect/Cause';
import * as Deferred from 'effect/Deferred';
import * as Duration from 'effect/Duration';
import * as Effect from 'effect/Effect';
import * as Exit from 'effect/Exit';
import { HttpClient, HttpClientResponse } from 'effect/http';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';
import { Router } from 'effect/ui';
import type { MessageLog } from 'effect/ui';
import { HtmlServer } from 'effect/ui/html';
import { HtmlLocator, HtmlPlay, TestHtmlHost } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import {
  AdminApiError,
  AdminBackend,
  makeLiveAdminBackend,
} from './api/AdminBackend.ts';
import type { AdminBackendService } from './api/AdminBackend.ts';
import { AdminApp } from './App.ts';
import {
  AdminCommandsLive,
  SignOutCommand,
  validateAndNormalizeMenuPdf,
} from './app/AdminCommands.ts';
import {
  epochMillisToIsoDay,
  formatFrenchDateTime,
  formatFrenchLongDay,
  groupIntoPeriods,
  isNextDay,
  isoDayOf,
} from './domain/models.ts';
import type {
  AdminUser,
  Announcement,
  BlockedDate,
  Booking,
  GiftCardAnalyticsResponse,
  Menu,
} from './domain/models.ts';
import { AdminRoute } from './routes.ts';
import { parsePreviewBlocks } from './views/AnnouncementView.ts';
import { handleAdminWorkerRequest } from './worker.ts';

const SAMPLE_USER: AdminUser = {
  displayName: 'David Bourmaud',
  email: 'david@lepetitsaintthomas.com',
  firstName: 'David',
  id: 'user_1',
  lastName: 'Bourmaud',
  picture: null,
};

interface SampleBackendOptions {
  readonly authenticated?: boolean;
  readonly overrides?: Partial<AdminBackendService>;
}

const SAMPLE_GIFT_CARD_ANALYTICS: GiftCardAnalyticsResponse = {
  byCoffret: [
    {
      coffretType: 'Coffret Découverte',
      compareCount: 1,
      compareVolumeCents: 16_700,
      countDelta: 1,
      currentCount: 2,
      currentVolumeCents: 33_400,
      volumeDeltaCents: 16_700,
      volumeDeltaPct: 100,
    },
    {
      coffretType: 'Coffret Maraîchin',
      compareCount: 1,
      compareVolumeCents: 14_700,
      countDelta: 0,
      currentCount: 1,
      currentVolumeCents: 14_700,
      volumeDeltaCents: 0,
      volumeDeltaPct: 0,
    },
  ],
  comparison: {
    averageCents: 15_700,
    count: 2,
    volumeCents: 31_400,
  },
  current: {
    averageCents: 16_033,
    count: 3,
    volumeCents: 48_100,
  },
  daily: [
    {
      compareCount: 1,
      compareCumulativeCents: 16_700,
      compareDate: '2025-12-01',
      compareVolumeCents: 16_700,
      currentCount: 2,
      currentCumulativeCents: 33_400,
      currentDate: '2026-12-01',
      currentVolumeCents: 33_400,
      dayIndex: 0,
      label: '1 déc.',
    },
    {
      compareCount: 1,
      compareCumulativeCents: 31_400,
      compareDate: '2025-12-02',
      compareVolumeCents: 14_700,
      currentCount: 1,
      currentCumulativeCents: 48_100,
      currentDate: '2026-12-02',
      currentVolumeCents: 14_700,
      dayIndex: 1,
      label: '2 déc.',
    },
  ],
  delta: {
    averageDeltaCents: 333,
    averageDeltaPct: 2.1,
    countDelta: 1,
    countDeltaPct: 50,
    volumeDeltaCents: 16_700,
    volumeDeltaPct: 53.2,
  },
  meta: {
    availableYears: [2025, 2026],
    excludedInRange: 1,
    maxDate: '2026-12-02',
    minDate: '2025-12-01',
    totalValidCards: 5,
    unpricedInRange: 0,
  },
  period: {
    compareFrom: '2025-12-01',
    compareTo: '2025-12-02',
    daysCount: 2,
    from: '2026-12-01',
    to: '2026-12-02',
  },
};

const makeSampleBackend = (
  options?: SampleBackendOptions
): AdminBackendService => {
  const authenticated = options?.authenticated ?? true;
  let menus: Menu[] = [
    {
      createdAt: '2026-06-01T10:00:00.000Z',
      id: 'm1',
      isActive: true,
      name: 'Menu de saison',
      pdfUrl: 'https://assets.lepetitsaintthomas.com/menus/menu.pdf',
      type: 'menu',
      updatedAt: '2026-06-02T10:00:00.000Z',
    },
    {
      createdAt: null,
      id: null,
      isActive: false,
      name: 'Noël',
      pdfUrl: null,
      type: 'christmas',
      updatedAt: null,
    },
  ];
  let announcement: Announcement = {
    content: '<p>Ouvert tout le week-end.</p>',
    id: 'a1',
    isActive: true,
    title: 'Menu de printemps',
    updatedAt: '2026-06-02T10:00:00.000Z',
  };
  let blockedDates: BlockedDate[] = [
    { date: '2026-08-15', reason: 'Congés annuels' },
    { date: '2026-08-16', reason: 'Congés annuels' },
  ];
  const bookings: Booking[] = [
    {
      arrivalDate: '2026-07-10T12:15:00.000Z',
      category: 'RESTAURANT',
      comment: 'Terrasse si possible',
      createdAt: '2026-06-01T09:00:00.000Z',
      email: 'alice@example.com',
      firstName: 'Alice',
      id: 'b1',
      lastName: 'Dupont',
      phone: '0612345678',
      seats: 4,
      updatedAt: '2026-06-01T09:00:00.000Z',
    },
    {
      arrivalDate: '2026-09-20T18:00:00.000Z',
      category: 'CATERING',
      createdAt: '2026-06-02T11:30:00.000Z',
      email: 'marc@example.com',
      firstName: 'Marc',
      id: 'b2',
      lastName: 'Leroy',
      phone: '0698765432',
      seats: 80,
      updatedAt: '2026-06-02T11:30:00.000Z',
    },
    {
      arrivalDate: '2026-07-10T17:30:00.000Z',
      category: 'WINEBAR',
      comment: 'Dégustation au comptoir',
      createdAt: '2026-07-10T22:30:00.000Z',
      email: 'claire@example.com',
      firstName: 'Claire',
      id: 'b3',
      lastName: 'Moreau',
      phone: '0611223344',
      seats: 2,
      updatedAt: '2026-07-10T22:30:00.000Z',
    },
  ];

  return {
    blockDates: (input) => {
      if (input.date !== undefined) {
        blockedDates = [
          ...blockedDates,
          { date: input.date, reason: input.reason ?? null },
        ];

        return Effect.succeed({ count: 1 });
      }

      if (input.from !== undefined && input.to !== undefined) {
        blockedDates = [
          ...blockedDates,
          { date: input.from, reason: input.reason ?? null },
          { date: input.to, reason: input.reason ?? null },
        ];

        return Effect.succeed({ count: 2 });
      }

      return Effect.succeed({ count: 0 });
    },
    deleteMenu: (type) => {
      menus = menus.map((item) =>
        item.type === type ? { ...item, isActive: false, pdfUrl: null } : item
      );

      return Effect.void;
    },
    exportBookingEmailsCsv: Effect.void,
    fetchAnnouncement: Effect.sync(() => announcement),
    fetchBlockedDates: () => Effect.sync(() => ({ blockedDates })),
    fetchBookings: (pageNumber, pageSize) =>
      Effect.succeed({
        bookings,
        count: bookings.length,
        pageNumber,
        pageSize,
      }),
    fetchGiftCardAnalytics: (params) =>
      Effect.succeed({
        ...SAMPLE_GIFT_CARD_ANALYTICS,
        period: {
          ...SAMPLE_GIFT_CARD_ANALYTICS.period,
          from: params.from,
          to: params.to,
        },
      }),
    fetchMenus: Effect.sync(() => menus),
    getSession: Effect.sync(() => (authenticated ? SAMPLE_USER : null)),
    loginWithGoogle: Effect.void,
    loginWithPasskey: Effect.succeed(authenticated),
    logout: Effect.void,
    registerPasskey: Effect.succeed(true),
    toggleAnnouncement: Effect.sync(() => {
      announcement = { ...announcement, isActive: !announcement.isActive };

      return announcement;
    }),
    toggleMenuActive: (type) => {
      let updated: Menu = {
        createdAt: '2026-04-01T10:00:00.000Z',
        id: 'menu-fallback',
        isActive: false,
        name: 'Menu',
        pdfUrl: null,
        type,
        updatedAt: '2026-04-01T10:00:00.000Z',
      };
      menus = menus.map((item) => {
        if (item.type === type) {
          updated = { ...item, isActive: !item.isActive };

          return updated;
        }

        return item;
      });

      return Effect.succeed(updated);
    },
    unblockDates: (dates) => {
      const toRemove = new Set(dates);
      blockedDates = blockedDates.filter((entry) => !toRemove.has(entry.date));

      return Effect.void;
    },
    updateAnnouncement: (title, content, isActive) => {
      announcement = { ...announcement, content, isActive, title };

      return Effect.succeed(announcement);
    },
    uploadMenuPdf: (type, _file, isActive) => {
      let updated: Menu = {
        createdAt: '2026-04-01T10:00:00.000Z',
        id: 'menu-fallback',
        isActive,
        name: 'Menu',
        pdfUrl: `https://assets.lepetitsaintthomas.com/menus/${type}.pdf`,
        type,
        updatedAt: '2026-04-01T10:00:00.000Z',
      };
      menus = menus.map((item) => {
        if (item.type === type) {
          updated = {
            ...item,
            isActive,
            pdfUrl: `https://assets.lepetitsaintthomas.com/menus/${type}.pdf`,
          };

          return updated;
        }

        return item;
      });

      return Effect.succeed(updated);
    },
    ...options?.overrides,
  };
};

const requireModel = <T>(model: T | undefined): T => {
  expect(model).toBeDefined();

  if (model === undefined) {
    throw new Error('Expected mounted admin model');
  }

  return model;
};

const TaggedMessageSchema = Schema.Struct({
  _tag: Schema.String,
});

const hasHandledMessage = (
  entries: readonly MessageLog.Entry[],
  tag: string
): boolean =>
  entries.some((entry) => {
    if (entry._tag !== 'Update') {
      return false;
    }

    const parsed = Schema.decodeUnknownOption(TaggedMessageSchema)(
      entry.message
    );

    return Option.isSome(parsed) && parsed.value._tag === tag;
  });

const failingAuthFetch = () => Promise.reject(new TypeError('Failed to fetch'));

const makeTestLayer = (url: string, options?: SampleBackendOptions) =>
  Layer.mergeAll(
    TestHost.layer(),
    TestHtmlHost.layer(),
    Router.memory({ routes: AdminRoute, url }),
    AdminCommandsLive.pipe(
      Layer.provide(Layer.succeed(AdminBackend, makeSampleBackend(options)))
    )
  );

describe('lpst-admin Effect UI application', () => {
  test('renders unauthenticated login screen with Google + Passkey and auth_failed notice', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testLogin() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Home({ search: { error: 'auth_failed' } }),
          });

          yield* play.expect(Locator.text('Administration')).toExist();
          yield* play
            .expect(
              Locator.text(
                'Authentification échouée. Seules les adresses email @lepetitsaintthomas.com sont autorisées.'
              )
            )
            .toExist();
          yield* play
            .expect(
              HtmlLocator.role('button', { name: 'Se connecter avec Google' })
            )
            .toExist();
          yield* play
            .expect(
              HtmlLocator.role('button', { name: "Utiliser une clé d'accès" })
            )
            .toExist();
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/?error=auth_failed', { authenticated: false })
        )
      )
    );
  });

  test('renders authenticated dashboard, navigates to menus, and deletes a menu via confirm dialog', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testMenus() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Menus(),
          });

          yield* play.expect(Locator.text('Gestion des Menus')).toExist();
          yield* play.expect(Locator.text('PDF téléchargé')).toExist();

          yield* play.click(HtmlLocator.role('button', { name: 'Supprimer' }));
          yield* play.expect(Locator.text('Supprimer le menu')).toExist();

          yield* play.click(
            Locator.make('confirm delete button', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Supprimer' })
              ).slice(1, 2)
            )
          );
          yield* play.expect(Locator.text('Menu supprimé')).toExist();
        })
      ).pipe(Effect.provide(makeTestLayer('/menus')))
    );
  });

  test('announcement view edits title/content, inserts toolbar snippet, and saves', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testAnnouncement() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Announcement(),
          });

          yield* play.expect(Locator.text('Annonce Popup')).toExist();
          yield* play.expect(Locator.text('Menu de printemps')).toExist();
          yield* play
            .expect(Locator.text('Ouvert tout le week-end.'))
            .toExist();

          yield* play.click(HtmlLocator.role('button', { name: 'Titre 2' }));
          yield* play.click(HtmlLocator.role('button', { name: 'Gras' }));
          yield* play.click(HtmlLocator.role('button', { name: 'Italique' }));
          yield* play.click(HtmlLocator.role('button', { name: 'Lien' }));

          yield* play.expect(Locator.text('Sous-titre')).toExist();
          yield* play.expect(Locator.text('texte en gras')).toExist();
          yield* play.expect(Locator.text('texte en italique')).toExist();
          yield* play
            .expect(HtmlLocator.role('link', { name: 'En savoir plus' }))
            .toExist();

          yield* play.click(
            HtmlLocator.role('button', { name: 'Enregistrer' })
          );
          yield* play.expect(Locator.text('Annonce mise à jour')).toExist();
        })
      ).pipe(Effect.provide(makeTestLayer('/announcement')))
    );
  });

  test('parsePreviewBlocks preserves loose inline snippets around blocks and strips unsafe link protocols', () => {
    const blocks = parsePreviewBlocks(
      [
        '<strong>Intro</strong>',
        '<p>Ouvert tout le week-end.</p>',
        '<em>Note intermédiaire</em>',
        '<h2>Horaires</h2>',
        '<strong>texte en gras</strong>',
        '<a href="https://lepetitsaintthomas.com">En savoir plus</a>',
        '<a href="javascript:alert(1)">Lien ignoré</a>',
      ].join('\n')
    );

    expect(blocks).toEqual([
      {
        kind: 'p',
        nodes: [{ kind: 'strong', text: 'Intro' }],
      },
      {
        kind: 'p',
        nodes: [{ kind: 'text', text: 'Ouvert tout le week-end.' }],
      },
      {
        kind: 'p',
        nodes: [{ kind: 'em', text: 'Note intermédiaire' }],
      },
      {
        kind: 'h2',
        nodes: [{ kind: 'text', text: 'Horaires' }],
      },
      {
        kind: 'p',
        nodes: [
          { kind: 'strong', text: 'texte en gras' },
          { kind: 'text', text: ' ' },
          {
            href: 'https://lepetitsaintthomas.com',
            kind: 'link',
            text: 'En savoir plus',
          },
          { kind: 'text', text: ' Lien ignoré' },
        ],
      },
    ]);
  });

  test('bookings view renders rows in Europe/Paris time and filters all categories including WINEBAR', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testBookings() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Bookings(),
          });

          yield* play.expect(Locator.text('Alice Dupont')).toExist();
          yield* play.expect(Locator.text('Marc Leroy')).toExist();
          yield* play.expect(Locator.text('Claire Moreau')).toExist();
          // 17:30 UTC in July is 19:30 Europe/Paris (CEST, UTC+2).
          yield* play.expect(Locator.text('10 juillet 2026 à 19:30')).toExist();

          yield* play.change(
            HtmlLocator.role('combobox', { name: 'Catégorie' }),
            'WINEBAR'
          );
          yield* play.expect(Locator.text('Claire Moreau')).toExist();
          yield* play.expect(Locator.text('Alice Dupont')).toBeAbsent();
          yield* play.expect(Locator.text('Marc Leroy')).toBeAbsent();

          yield* play.change(
            HtmlLocator.role('combobox', { name: 'Catégorie' }),
            'CATERING'
          );
          yield* play.expect(Locator.text('Marc Leroy')).toExist();
          yield* play.expect(Locator.text('Alice Dupont')).toBeAbsent();
        })
      ).pipe(Effect.provide(makeTestLayer('/bookings')))
    );
  });

  test('Escape closes confirmation modals cleanly', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testEscapeModal() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Menus(),
          });

          yield* play.click(HtmlLocator.role('button', { name: 'Supprimer' }));
          yield* play.expect(Locator.text('Supprimer le menu')).toExist();

          yield* play.press('Escape');
          yield* play.expect(Locator.text('Supprimer le menu')).toBeAbsent();
        })
      ).pipe(Effect.provide(makeTestLayer('/menus')))
    );
  });

  test('availability view groups consecutive blocked days into periods and unblocks them', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testAvailability() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Availability(),
          });

          yield* play.expect(Locator.text('Disponibilités')).toExist();
          yield* play
            .expect(Locator.text('2 jours · Congés annuels'))
            .toExist();

          yield* play.click(
            HtmlLocator.role('button', { name: 'Débloquer la période' })
          );
          yield* play.expect(Locator.text('Débloquer la période ?')).toExist();
          yield* play.click(
            Locator.make('confirm unblock period button', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Débloquer la période' })
              ).slice(1, 2)
            )
          );
          yield* play.expect(Locator.text('Période débloquée')).toExist();
        })
      ).pipe(Effect.provide(makeTestLayer('/availability')))
    );
  });

  test('property switcher displays coming soon for Le Clos and sign out returns to login', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testShellActions() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Home({ search: {} }),
          });

          yield* play.expect(Locator.text('Le Petit Saint Thomas')).toExist();

          yield* play.change(
            Locator.make('desktop property selector', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('combobox', { name: 'Établissement' })
              ).slice(0, 1)
            ),
            'leclos'
          );
          yield* play.expect(Locator.text('Bientôt disponible')).toExist();
          yield* play
            .expect(Locator.text('Le Clos du Petit Saint Thomas'))
            .toExist();

          yield* play.click(
            Locator.make('desktop sign out button', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Déconnexion' })
              ).slice(0, 1)
            )
          );
          yield* play
            .expect(
              HtmlLocator.role('button', { name: 'Se connecter avec Google' })
            )
            .toExist();
        })
      ).pipe(Effect.provide(makeTestLayer('/')))
    );
  });

  test('failed sign out keeps user authenticated and shows an error toast', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testSignOutFailure() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Menus(),
          });

          yield* play.expect(Locator.text('Gestion des Menus')).toExist();
          yield* play.expect(Locator.text('PDF téléchargé')).toExist();

          yield* play.click(
            Locator.make('desktop sign out button', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Déconnexion' })
              ).slice(0, 1)
            )
          );

          yield* play.expect(Locator.text('Déconnexion impossible')).toExist();
          yield* play.expect(Locator.text('Gestion des Menus')).toExist();
          yield* play.expect(Locator.text('PDF téléchargé')).toExist();
          yield* play
            .expect(
              HtmlLocator.role('button', { name: 'Se connecter avec Google' })
            )
            .toBeAbsent();
          const model = requireModel(play.root.model());

          expect(model.authStatus).toBe('authenticated');
          expect(model.user?.email).toBe(SAMPLE_USER.email);
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/menus', {
            overrides: {
              logout: Effect.fail(
                new AdminApiError({
                  message: 'Déconnexion impossible',
                  status: 503,
                })
              ),
            },
          })
        )
      )
    );
  });

  test('failed sign out without an error detail uses the default French error toast', async () => {
    const nullErrorSignOutLayer = Layer.mergeAll(
      TestHost.layer(),
      TestHtmlHost.layer(),
      Router.memory({ routes: AdminRoute, url: '/menus' }),
      AdminCommandsLive.pipe(
        Layer.provide(Layer.succeed(AdminBackend, makeSampleBackend()))
      ),
      SignOutCommand.toLayer(
        Effect.succeed(() =>
          Effect.succeed({ error: null, ok: false, unauthorized: false })
        )
      )
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testSignOutDefaultError() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Menus(),
          });

          yield* play.expect(Locator.text('Gestion des Menus')).toExist();

          yield* play.click(
            Locator.make('desktop sign out button', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Déconnexion' })
              ).slice(0, 1)
            )
          );

          yield* play
            .expect(Locator.text('Erreur lors de la déconnexion'))
            .toExist();
          const model = requireModel(play.root.model());

          expect(model.authStatus).toBe('authenticated');
          expect(model.user?.email).toBe(SAMPLE_USER.email);
        })
      ).pipe(Effect.provide(nullErrorSignOutLayer))
    );
  });

  test('successful sign out clears cached private admin state, drafts, and confirm modals', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testSignOutClearsPrivateState() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Announcement(),
          });

          yield* play.expect(Locator.text('Annonce Popup')).toExist();
          yield* play.type(
            Locator.attr('id', 'announcement-title'),
            'Brouillon confidentiel'
          );
          yield* play.type(
            Locator.attr('id', 'announcement-content'),
            '<p>Contenu privé</p>'
          );

          yield* play.click(
            Locator.make('desktop bookings nav', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Réservations' })
              ).slice(0, 1)
            )
          );
          yield* play.expect(Locator.text('Alice Dupont')).toExist();

          yield* play.click(
            Locator.make('desktop availability nav', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Disponibilités' })
              ).slice(0, 1)
            )
          );
          yield* play
            .expect(Locator.text('2 jours · Congés annuels'))
            .toExist();

          yield* play.click(
            Locator.make('desktop menus nav', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Menus' })
              ).slice(0, 1)
            )
          );
          yield* play.expect(Locator.text('PDF téléchargé')).toExist();
          yield* play.click(HtmlLocator.role('button', { name: 'Supprimer' }));
          yield* play.expect(Locator.text('Supprimer le menu')).toExist();

          yield* play.click(
            Locator.make('desktop sign out button', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Déconnexion' })
              ).slice(0, 1)
            )
          );

          yield* play
            .expect(
              HtmlLocator.role('button', { name: 'Se connecter avec Google' })
            )
            .toExist();
          yield* play.expect(Locator.text('Supprimer le menu')).toBeAbsent();

          const model = requireModel(play.root.model());

          expect(model.authStatus).toBe('unauthenticated');
          expect(model.user).toBeNull();
          expect(model.route._tag).toBe('Home');
          expect(model.menus).toEqual([]);
          expect(model.bookings).toEqual([]);
          expect(model.bookingsTotal).toBe(0);
          expect(model.announcement).toBeNull();
          expect(model.announcementTitleDraft).toBe('');
          expect(model.announcementContentDraft).toBe('');
          expect(model.announcementIsActiveDraft).toBe(false);
          expect(model.blockedDates).toEqual([]);
          expect(model.confirmDeleteMenuType).toBeNull();
          expect(model.confirmUnblockPeriod).toBeNull();
          expect(model.toasts).toEqual([]);
          expect(model.mobileDrawerOpen).toBe(false);
        })
      ).pipe(Effect.provide(makeTestLayer('/announcement')))
    );
  });

  test('in-flight route loads that resolve after sign out do not repopulate private state', async () => {
    await Effect.runPromise(
      Effect.gen(function* testLateLoadIgnoredAfterSignOut() {
        const gate = yield* Deferred.make<void>();
        const base = makeSampleBackend();
        const layer = makeTestLayer('/menus', {
          overrides: {
            fetchMenus: Deferred.await(gate).pipe(
              Effect.andThen(base.fetchMenus)
            ),
          },
        });

        yield* Effect.scoped(
          Effect.gen(function* driveSignOutDuringLoad() {
            const play = yield* HtmlPlay.make(AdminApp, {
              route: AdminRoute.Menus(),
            });

            yield* play
              .expect(Locator.attr('aria-label', 'Chargement'))
              .toExist();

            yield* play.click(
              Locator.make('desktop sign out button', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Déconnexion' })
                ).slice(0, 1)
              )
            );
            yield* play
              .expect(
                HtmlLocator.role('button', { name: 'Se connecter avec Google' })
              )
              .toExist();

            yield* Deferred.succeed(gate, undefined);
            yield* TestHost.settle;
            yield* play
              .expect(
                HtmlLocator.role('button', { name: 'Se connecter avec Google' })
              )
              .toExist();

            expect(hasHandledMessage(play.root.log(), 'MenusLoaded')).toBe(
              true
            );
            const model = requireModel(play.root.model());

            expect(model.authStatus).toBe('unauthenticated');
            expect(model.menus).toEqual([]);
          })
        ).pipe(Effect.provide(layer));
      })
    );
  });

  test('in-flight mutations and passkey registration resolving after sign out do not leak private data or UI notices', async () => {
    await Effect.runPromise(
      Effect.gen(function* testLateMutationsIgnoredAfterSignOut() {
        const saveGate = yield* Deferred.make<void>();
        const deleteGate = yield* Deferred.make<void>();
        const passkeyGate = yield* Deferred.make<void>();
        const base = makeSampleBackend();
        const layer = makeTestLayer('/announcement', {
          overrides: {
            deleteMenu: (type) =>
              Deferred.await(deleteGate).pipe(
                Effect.andThen(base.deleteMenu(type))
              ),
            registerPasskey: Deferred.await(passkeyGate).pipe(Effect.as(false)),
            updateAnnouncement: (title, content, isActive) =>
              Deferred.await(saveGate).pipe(
                Effect.andThen(
                  base.updateAnnouncement(title, content, isActive)
                )
              ),
          },
        });

        yield* Effect.scoped(
          Effect.gen(function* driveMutationsDuringSignOut() {
            const play = yield* HtmlPlay.make(AdminApp, {
              route: AdminRoute.Announcement(),
            });

            yield* play.expect(Locator.text('Menu de printemps')).toExist();
            yield* play.click(
              HtmlLocator.role('button', { name: 'Enregistrer' })
            );

            yield* play.click(
              Locator.make('desktop menus nav', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Menus' })
                ).slice(0, 1)
              )
            );
            yield* play.expect(Locator.text('PDF téléchargé')).toExist();
            yield* play.click(
              HtmlLocator.role('button', { name: 'Supprimer' })
            );
            yield* play.click(
              Locator.make('confirm delete button', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Supprimer' })
                ).slice(1, 2)
              )
            );

            yield* play.click(
              Locator.make('desktop home nav', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Accueil administration' })
                ).slice(0, 1)
              )
            );
            yield* play.click(
              HtmlLocator.role('button', { name: "Ajouter une clé d'accès" })
            );

            yield* play.click(
              Locator.make('desktop sign out button', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Déconnexion' })
                ).slice(0, 1)
              )
            );
            yield* play
              .expect(
                HtmlLocator.role('button', { name: 'Se connecter avec Google' })
              )
              .toExist();

            yield* Deferred.succeed(saveGate, undefined);
            yield* Deferred.succeed(deleteGate, undefined);
            yield* Deferred.succeed(passkeyGate, undefined);
            yield* TestHost.settle;

            expect(
              hasHandledMessage(play.root.log(), 'AnnouncementSaved')
            ).toBe(true);
            expect(hasHandledMessage(play.root.log(), 'MenuDeleted')).toBe(
              true
            );
            expect(
              hasHandledMessage(play.root.log(), 'PasskeyRegistered')
            ).toBe(true);

            yield* play
              .expect(Locator.text('Annonce mise à jour'))
              .toBeAbsent();
            yield* play.expect(Locator.text('Menu supprimé')).toBeAbsent();
            yield* play
              .expect(
                Locator.text(
                  "La connexion par clé d'accès a échoué. Connectez-vous avec Google, puis enregistrez une clé sur cet appareil."
                )
              )
              .toBeAbsent();

            const model = requireModel(play.root.model());

            expect(model.authStatus).toBe('unauthenticated');
            expect(model.announcement).toBeNull();
            expect(model.announcementTitleDraft).toBe('');
            expect(model.announcementContentDraft).toBe('');
            expect(model.menus).toEqual([]);
            expect(model.toasts).toEqual([]);
            expect(model.passkeyState).toBe('idle');
          })
        ).pipe(Effect.provide(layer));
      })
    );
  });

  test('a late failing sign-out response after already signing out does not show a toast on the login screen', async () => {
    await Effect.runPromise(
      Effect.gen(function* testDoubleSignOutRace() {
        const firstLogoutGate = yield* Deferred.make<void>();
        const secondLogoutGate = yield* Deferred.make<void>();
        let logoutCalls = 0;

        const layer = makeTestLayer('/menus', {
          overrides: {
            logout: Effect.suspend(() => {
              logoutCalls += 1;

              if (logoutCalls === 1) {
                return Deferred.await(firstLogoutGate);
              }

              return Deferred.await(secondLogoutGate).pipe(
                Effect.andThen(
                  Effect.fail(
                    new AdminApiError({
                      message: 'Session déjà fermée',
                      status: 401,
                    })
                  )
                )
              );
            }),
          },
        });

        yield* Effect.scoped(
          Effect.gen(function* driveDoubleSignOut() {
            const play = yield* HtmlPlay.make(AdminApp, {
              route: AdminRoute.Menus(),
            });

            yield* play.expect(Locator.text('Gestion des Menus')).toExist();

            const signOutButton = Locator.make(
              'desktop sign out button',
              (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Déconnexion' })
                ).slice(0, 1)
            );

            // Click sign out twice while the first logout request is still in flight.
            yield* play.click(signOutButton);
            yield* play.click(signOutButton);

            yield* Deferred.succeed(firstLogoutGate, undefined);
            yield* play
              .expect(
                HtmlLocator.role('button', { name: 'Se connecter avec Google' })
              )
              .toExist();

            yield* Deferred.succeed(secondLogoutGate, undefined);
            yield* TestHost.settle;

            expect(logoutCalls).toBe(2);
            yield* play
              .expect(Locator.text('Session déjà fermée'))
              .toBeAbsent();
            const model = requireModel(play.root.model());

            expect(model.authStatus).toBe('unauthenticated');
            expect(model.toasts).toEqual([]);
          })
        ).pipe(Effect.provide(layer));
      })
    );
  });

  test('failed passkey sign in keeps user unauthenticated and renders the login passkey error', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testPasskeyFailure() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Menus(),
          });

          yield* play.click(
            HtmlLocator.role('button', { name: "Utiliser une clé d'accès" })
          );

          yield* play
            .expect(
              Locator.text(
                "La connexion par clé d'accès a échoué. Connectez-vous avec Google, puis enregistrez une clé sur cet appareil."
              )
            )
            .toExist();

          const model = requireModel(play.root.model());

          expect(model.authStatus).toBe('unauthenticated');
          expect(model.user).toBeNull();
          expect(model.passkeyState).toBe('failed');
          expect(model.menusLoading).toBe(false);
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/menus', {
            authenticated: false,
            overrides: {
              loginWithPasskey: Effect.succeed(false),
            },
          })
        )
      )
    );
  });

  test('navigating back to a route after a fetch error clears the stale error and shows the loading spinner', async () => {
    await Effect.runPromise(
      Effect.gen(function* testStaleErrorClearedOnRouteReload() {
        const retryGate = yield* Deferred.make<void>();
        const base = makeSampleBackend();
        let menuAttempts = 0;

        const layer = makeTestLayer('/menus', {
          overrides: {
            fetchMenus: Effect.suspend(() => {
              menuAttempts += 1;

              if (menuAttempts === 1) {
                return Effect.fail(
                  new AdminApiError({
                    message: 'Service temporairement indisponible',
                    status: 503,
                  })
                );
              }

              return Deferred.await(retryGate).pipe(
                Effect.andThen(base.fetchMenus)
              );
            }),
          },
        });

        yield* Effect.scoped(
          Effect.gen(function* driveReload() {
            const play = yield* HtmlPlay.make(AdminApp, {
              route: AdminRoute.Menus(),
            });

            yield* play
              .expect(Locator.text('Service temporairement indisponible'))
              .toExist();

            yield* play.click(
              Locator.make('desktop home nav', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Accueil administration' })
                ).slice(0, 1)
              )
            );
            yield* play.expect(Locator.text('Bonjour David')).toExist();

            yield* play.click(
              Locator.make('desktop menus nav', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Menus' })
                ).slice(0, 1)
              )
            );

            yield* play
              .expect(Locator.text('Service temporairement indisponible'))
              .toBeAbsent();
            yield* play
              .expect(Locator.attr('aria-label', 'Chargement'))
              .toExist();

            yield* Deferred.succeed(retryGate, undefined);
            yield* play.expect(Locator.text('PDF téléchargé')).toExist();
          })
        ).pipe(Effect.provide(layer));
      })
    );
  });

  test('passkey sign in sets the active route loading flag until route data resolves', async () => {
    const routeCases = [
      {
        loadedText: 'PDF téléchargé',
        loadingKey: 'menusLoading',
        route: AdminRoute.Menus(),
        url: '/menus',
      },
      {
        loadedText: 'Menu de printemps',
        loadingKey: 'announcementLoading',
        route: AdminRoute.Announcement(),
        url: '/announcement',
      },
      {
        loadedText: 'Alice Dupont',
        loadingKey: 'bookingsLoading',
        route: AdminRoute.Bookings(),
        url: '/bookings',
      },
      {
        loadedText: '2 jours · Congés annuels',
        loadingKey: 'blockedDatesLoading',
        route: AdminRoute.Availability(),
        url: '/availability',
      },
    ] as const;

    for (const testCase of routeCases) {
      await Effect.runPromise(
        Effect.gen(function* testPasskeyRouteLoading() {
          const gate = yield* Deferred.make<void>();
          let signedIn = false;
          const base = makeSampleBackend({ authenticated: false });

          const layer = makeTestLayer(testCase.url, {
            authenticated: false,
            overrides: {
              fetchAnnouncement: Deferred.await(gate).pipe(
                Effect.andThen(base.fetchAnnouncement)
              ),
              fetchBlockedDates: (from, to) =>
                Deferred.await(gate).pipe(
                  Effect.andThen(base.fetchBlockedDates(from, to))
                ),
              fetchBookings: (pageNumber, pageSize) =>
                Deferred.await(gate).pipe(
                  Effect.andThen(base.fetchBookings(pageNumber, pageSize))
                ),
              fetchMenus: Deferred.await(gate).pipe(
                Effect.andThen(base.fetchMenus)
              ),
              getSession: Effect.sync(() => (signedIn ? SAMPLE_USER : null)),
              loginWithPasskey: Effect.sync(() => {
                signedIn = true;

                return true;
              }),
            },
          });

          yield* Effect.scoped(
            Effect.gen(function* drivePasskey() {
              const play = yield* HtmlPlay.make(AdminApp, {
                route: testCase.route,
              });

              yield* play
                .expect(
                  HtmlLocator.role('button', {
                    name: "Utiliser une clé d'accès",
                  })
                )
                .toExist();

              yield* play.click(
                HtmlLocator.role('button', {
                  name: "Utiliser une clé d'accès",
                })
              );

              yield* play
                .expect(Locator.attr('aria-label', 'Chargement'))
                .toExist();

              const loadingModel = requireModel(play.root.model());

              expect(loadingModel.authStatus).toBe('authenticated');
              expect(loadingModel[testCase.loadingKey]).toBe(true);
              expect(loadingModel.menusLoading).toBe(
                testCase.loadingKey === 'menusLoading'
              );
              expect(loadingModel.announcementLoading).toBe(
                testCase.loadingKey === 'announcementLoading'
              );
              expect(loadingModel.bookingsLoading).toBe(
                testCase.loadingKey === 'bookingsLoading'
              );
              expect(loadingModel.blockedDatesLoading).toBe(
                testCase.loadingKey === 'blockedDatesLoading'
              );

              yield* Deferred.succeed(gate, undefined);

              yield* play.expect(Locator.text(testCase.loadedText)).toExist();
              expect(requireModel(play.root.model())[testCase.loadingKey]).toBe(
                false
              );
            })
          ).pipe(Effect.provide(layer));
        })
      );
    }
  });

  test('SSR renders admin shell HTML cleanly', async () => {
    const rendered = await Effect.runPromise(
      HtmlServer.renderToHtml(AdminApp, {
        route: AdminRoute.Home({ search: {} }),
      }).pipe(Effect.provide(makeTestLayer('/')))
    );

    expect(rendered.html).toContain('Chargement');
  });

  test('date formatting and day bucketing respect Europe/Paris CEST and CET offsets', () => {
    expect(formatFrenchDateTime('2026-07-10T17:30:00.000Z')).toBe(
      '10 juillet 2026 à 19:30'
    );
    expect(formatFrenchDateTime('2026-01-15T17:30:00.000Z')).toBe(
      '15 janvier 2026 à 18:30'
    );
    expect(formatFrenchDateTime('2026-07-10')).toBe('10 juillet 2026');
    // 22:30 UTC in July is 00:30 next day in Europe/Paris.
    expect(isoDayOf('2026-07-10T22:30:00.000Z')).toBe('2026-07-11');
    // Plain calendar dates stay untouched.
    expect(isoDayOf('2026-07-10')).toBe('2026-07-10');
    // 2026-07-10T22:30:00.000Z epoch millis -> 2026-07-11 in Paris.
    expect(epochMillisToIsoDay(1_783_722_600_000)).toBe('2026-07-11');
  });

  test('groupIntoPeriods merges adjacent dates with matching reason and splits distinct reasons', () => {
    expect(isNextDay('2026-08-31', '2026-09-01')).toBe(true);
    expect(isNextDay('2026-02-28', '2026-03-01')).toBe(true);
    expect(formatFrenchLongDay('2026-08-15')).toBe('samedi 15 août 2026');

    const periods = groupIntoPeriods([
      { date: '2026-08-17', reason: 'Férié' },
      { date: '2026-08-15', reason: 'Congés' },
      { date: '2026-08-16', reason: 'Congés' },
    ]);

    expect(periods).toEqual([
      {
        dates: ['2026-08-15', '2026-08-16'],
        from: '2026-08-15',
        reason: 'Congés',
        to: '2026-08-16',
      },
      {
        dates: ['2026-08-17'],
        from: '2026-08-17',
        reason: 'Férié',
        to: '2026-08-17',
      },
    ]);
  });

  test('Cloudflare Worker entry serves /api/health and /api/config with security and noindex headers', async () => {
    const healthRes = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/api/health'),
      { API_URL: 'https://api.lepetitsaintthomas.com' }
    );

    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(healthRes.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(await healthRes.json()).toEqual({
      app: 'lpst-admin',
      ok: true,
      siteUrl: 'https://admin.lepetitsaintthomas.com',
    });

    const configRes = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/api/config'),
      { API_URL: 'https://api.example.com' }
    );

    expect(configRes.status).toBe(200);
    expect(await configRes.json()).toEqual({
      apiUrl: 'https://api.example.com',
      appName: 'lpst-admin',
      siteUrl: 'https://admin.lepetitsaintthomas.com',
    });
  });

  test('Cloudflare Worker entry canonicalizes host/protocol/trailing slash with 301 and marks 404 no-store + noindex', async () => {
    const httpTrailing = await handleAdminWorkerRequest(
      new Request('http://admin.lepetitsaintthomas.com/bookings/'),
      {}
    );

    expect(httpTrailing.status).toBe(301);
    expect(httpTrailing.headers.get('location')).toBe(
      'https://admin.lepetitsaintthomas.com/bookings'
    );
    expect(httpTrailing.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    const wwwDupSlash = await handleAdminWorkerRequest(
      new Request('https://www.admin.lepetitsaintthomas.com/menus//'),
      {}
    );

    expect(wwwDupSlash.status).toBe(301);
    expect(wwwDupSlash.headers.get('location')).toBe(
      'https://admin.lepetitsaintthomas.com/menus'
    );

    const notFound = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/nonexistent'),
      {}
    );

    expect(notFound.status).toBe(404);
    expect(notFound.headers.get('cache-control')).toBe('no-store');
    expect(notFound.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    const assetsNotFound = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/missing-asset'),
      {
        ASSETS: {
          fetch: () =>
            Promise.resolve(new Response('Not found', { status: 404 })),
        },
        SITE_URL: 'not-a-valid-url',
      }
    );

    expect(assetsNotFound.status).toBe(404);
    expect(assetsNotFound.headers.get('cache-control')).toBe('no-store');
    expect(assetsNotFound.headers.get('x-robots-tag')).toBe(
      'noindex, nofollow'
    );
  });

  test('Cloudflare Worker entry prevents proto cache poisoning, enforces GET/HEAD on /api/*, returns 404 JSON on unknown /api/*, disables HTML caching, and handles ASSETS errors cleanly', async () => {
    // Spoofed X-Forwarded-Proto: http on https:// URL must NOT cache a 24h 301 self-redirect.
    const spoofedProto = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/menus', {
        headers: { 'x-forwarded-proto': 'http' },
      }),
      {}
    );
    expect(spoofedProto.status).toBe(301);
    expect(spoofedProto.headers.get('cache-control')).toBe('no-store');

    // Non-GET/HEAD on /api/health and /api/config must fail with 405 Method Not Allowed.
    const postHealth = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/api/health', {
        method: 'POST',
      }),
      {}
    );
    expect(postHealth.status).toBe(405);
    expect(postHealth.headers.get('allow')).toBe('GET, HEAD');

    const postConfig = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/api/config', {
        method: 'DELETE',
      }),
      {}
    );
    expect(postConfig.status).toBe(405);

    // Unknown /api/* routes must return 404 JSON instead of falling through to SPA 200 index.html.
    let assetsCalled = false;
    const unknownApi = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/api/unknown-route'),
      {
        ASSETS: {
          fetch: () => {
            assetsCalled = true;

            return Promise.resolve(
              new Response('<!doctype html><html></html>', {
                headers: { 'content-type': 'text/html' },
                status: 200,
              })
            );
          },
        },
      }
    );
    expect(unknownApi.status).toBe(404);
    expect(assetsCalled).toBe(false);
    expect(unknownApi.headers.get('cache-control')).toBe('no-store');
    expect(await unknownApi.json()).toMatchObject({
      status: 404,
      tag: 'NotFoundError',
    });

    // SPA HTML shell from ASSETS must carry private, no-cache, no-store to prevent stale chunk 404s.
    const spaHtml = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/bookings'),
      {
        ASSETS: {
          fetch: () =>
            Promise.resolve(
              new Response('<!doctype html><html></html>', {
                headers: {
                  'cache-control': 'public, max-age=3600',
                  'content-type': 'text/html; charset=utf-8',
                },
                status: 200,
              })
            ),
        },
      }
    );
    expect(spaHtml.status).toBe(200);
    expect(spaHtml.headers.get('cache-control')).toBe(
      'private, no-cache, no-store'
    );
    expect(spaHtml.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    // ASSETS.fetch failure returns a clean 502 no-store instead of crashing with Error 1101.
    const assetsCrash = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/bookings'),
      {
        ASSETS: {
          fetch: () => Promise.reject(new Error('ASSETS binding unavailable')),
        },
      }
    );
    expect(assetsCrash.status).toBe(502);
    expect(assetsCrash.headers.get('cache-control')).toBe('no-store');
    expect(assetsCrash.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    // Non-404 4xx responses from ASSETS (e.g. 405 Method Not Allowed on POST /bookings) also receive no-store.
    const assets405 = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/bookings', {
        method: 'POST',
      }),
      {
        ASSETS: {
          fetch: () =>
            Promise.resolve(
              new Response('Method Not Allowed', { status: 405 })
            ),
        },
      }
    );
    expect(assets405.status).toBe(405);
    expect(assets405.headers.get('cache-control')).toBe('no-store');
  });

  test('makeLiveAdminBackend aborts stalled HttpClient headers and stalled CSV body streams with 504 AdminApiError', async () => {
    const stalledHeaderClient = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make(() => Effect.never)
    );

    const headerTimeoutExit = await Effect.runPromiseExit(
      Effect.gen(function* runStalledMenus() {
        const backend = yield* makeLiveAdminBackend(
          'https://api.example.test',
          { requestTimeout: Duration.millis(30) }
        );

        return yield* backend.fetchMenus;
      }).pipe(Effect.provide(stalledHeaderClient))
    );

    expect(Exit.isFailure(headerTimeoutExit)).toBe(true);
    if (Exit.isFailure(headerTimeoutExit)) {
      const error = Option.getOrUndefined(
        Cause.findErrorOption(headerTimeoutExit.cause)
      );
      expect(error).toBeInstanceOf(AdminApiError);
      expect(error?.status).toBe(504);
      expect(error?.message).toContain('délai dépassé');
    }

    const stalledBodyClient = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) =>
        Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(
              new ReadableStream<Uint8Array>({
                start(controller) {
                  controller.enqueue(
                    new TextEncoder().encode('email,firstName,lastName\n')
                  );
                },
              }),
              { headers: { 'content-type': 'text/csv' }, status: 200 }
            )
          )
        )
      )
    );

    const csvBodyTimeoutExit = await Effect.runPromiseExit(
      Effect.gen(function* runStalledCsv() {
        const backend = yield* makeLiveAdminBackend(
          'https://api.example.test',
          { requestTimeout: Duration.millis(30) }
        );

        return yield* backend.exportBookingEmailsCsv;
      }).pipe(Effect.provide(stalledBodyClient))
    );

    expect(Exit.isFailure(csvBodyTimeoutExit)).toBe(true);
    if (Exit.isFailure(csvBodyTimeoutExit)) {
      const error = Option.getOrUndefined(
        Cause.findErrorOption(csvBodyTimeoutExit.cause)
      );
      expect(error).toBeInstanceOf(AdminApiError);
      expect(error?.status).toBe(504);
      expect(error?.message).toContain('délai dépassé');
    }
  });

  test('navigates to /gift-cards, renders KPIs, switches chart modes, presets, and compare year', async () => {
    const requestedParams: {
      readonly compareYear?: number;
      readonly from: string;
      readonly to: string;
    }[] = [];

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testGiftCards() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.GiftCards(),
          });

          yield* play.expect(Locator.text('Bons vendus')).toExist();
          yield* play.expect(Locator.text("Chiffre d'affaires")).toExist();
          yield* play.expect(Locator.text('Panier moyen')).toExist();
          yield* play.expect(Locator.text('Évolution cumulée (€)')).toExist();
          yield* play.expect(Locator.text('Coffret Découverte')).toExist();
          yield* play.expect(Locator.text('Coffret Maraîchin')).toExist();
          expect(requestedParams).toHaveLength(1);

          yield* play.click(HtmlLocator.role('tab', { name: 'Volume (€)' }));
          yield* play.expect(Locator.text('Volume quotidien (€)')).toExist();

          yield* play.click(HtmlLocator.role('tab', { name: 'Bons (#)' }));
          yield* play.expect(Locator.text('Bons vendus par jour')).toExist();

          yield* play.click(HtmlLocator.role('button', { name: '30 jours' }));
          expect(requestedParams).toHaveLength(2);
        }).pipe(
          Effect.provide(
            makeTestLayer('/gift-cards', {
              overrides: {
                fetchGiftCardAnalytics: (params) => {
                  requestedParams.push(params);

                  return Effect.succeed({
                    ...SAMPLE_GIFT_CARD_ANALYTICS,
                    period: {
                      ...SAMPLE_GIFT_CARD_ANALYTICS.period,
                      from: params.from,
                      to: params.to,
                    },
                  });
                },
              },
            })
          )
        )
      )
    );
  });

  test('makeLiveAdminBackend.fetchGiftCardAnalytics queries /gift-card/analytics with search params', async () => {
    let capturedUrl = '';
    const mockClient = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) => {
        capturedUrl = request.url;

        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(JSON.stringify(SAMPLE_GIFT_CARD_ANALYTICS), {
              headers: { 'content-type': 'application/json' },
              status: 200,
            })
          )
        );
      })
    );

    const result = await Effect.runPromise(
      Effect.gen(function* runFetch() {
        const backend = yield* makeLiveAdminBackend('https://api.example.test');

        return yield* backend.fetchGiftCardAnalytics({
          compareYear: 2025,
          from: '2026-12-01',
          to: '2026-12-02',
        });
      }).pipe(Effect.provide(mockClient))
    );

    expect(capturedUrl).toBe(
      'https://api.example.test/gift-card/analytics?from=2026-12-01&to=2026-12-02&compareYear=2025'
    );
    expect(result.current.volumeCents).toBe(48_100);
  });

  test('unauthenticated routes always expose neutral Administration title without leaking route names', async () => {
    const menusSsr = await Effect.runPromise(
      HtmlServer.renderToHtml(AdminApp, {
        route: AdminRoute.Menus(),
      }).pipe(Effect.provide(makeTestLayer('/menus', { authenticated: false })))
    );

    expect(menusSsr.head).toContain('Administration — Le Petit Saint Thomas');
    expect(menusSsr.head).not.toContain('Menus —');

    const notFoundSsr = await Effect.runPromise(
      HtmlServer.renderToHtml(AdminApp, {
        route: AdminRoute.NotFound({ params: { '*': 'missing' } }),
      }).pipe(
        Effect.provide(makeTestLayer('/missing', { authenticated: false }))
      )
    );

    expect(notFoundSsr.head).toContain(
      'Administration — Le Petit Saint Thomas'
    );
    expect(notFoundSsr.head).not.toContain('Page introuvable');
  });

  test('HTTP 401 session expiry clears private data, returns to login, and notifies user in French', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testSessionExpiry() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Bookings(),
          });

          yield* play.expect(Locator.text('Alice Dupont')).toExist();

          yield* play.click(
            Locator.make('desktop menus nav', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Menus' })
              ).slice(0, 1)
            )
          );

          yield* play
            .expect(
              HtmlLocator.role('button', { name: 'Se connecter avec Google' })
            )
            .toExist();
          yield* play
            .expect(
              Locator.text('Votre session a expiré. Veuillez vous reconnecter.')
            )
            .toExist();

          const model = requireModel(play.root.model());

          expect(model.authStatus).toBe('unauthenticated');
          expect(model.user).toBeNull();
          expect(model.bookings).toEqual([]);
          expect(model.menus).toEqual([]);
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/bookings', {
            overrides: {
              fetchMenus: Effect.fail(
                new AdminApiError({
                  message: 'Not authenticated',
                  status: 401,
                })
              ),
            },
          })
        )
      )
    );
  });

  test('signing out and re-authenticating with a passkey loads /gift-cards cleanly without stalling', async () => {
    let signedIn = true;

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testSignOutPasskeyGiftCards() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Home({ search: {} }),
          });

          yield* play.expect(Locator.text('Bonjour David')).toExist();

          yield* play.click(
            Locator.make('desktop sign out button', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Déconnexion' })
              ).slice(0, 1)
            )
          );
          yield* play
            .expect(
              HtmlLocator.role('button', { name: "Utiliser une clé d'accès" })
            )
            .toExist();

          yield* play.click(
            HtmlLocator.role('button', { name: "Utiliser une clé d'accès" })
          );
          yield* play.expect(Locator.text('Bonjour David')).toExist();

          yield* play.click(
            Locator.make('desktop gift cards nav', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Bons cadeaux' })
              ).slice(0, 1)
            )
          );

          yield* play.expect(Locator.text('Coffret Découverte')).toExist();
          const model = requireModel(play.root.model());

          expect(model.giftCardLoading).toBe(false);
          expect(model.giftCardFrom.length).toBeGreaterThan(0);
          expect(model.giftCardTo.length).toBeGreaterThan(0);
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/', {
            overrides: {
              getSession: Effect.sync(() => (signedIn ? SAMPLE_USER : null)),
              loginWithPasskey: Effect.sync(() => {
                signedIn = true;

                return true;
              }),
              logout: Effect.sync(() => {
                signedIn = false;
              }),
            },
          })
        )
      )
    );
  });

  test('gift cards shows exact range/API errors without invalid-range infinite spinner on route return', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testGiftCardErrors() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.GiftCards(),
          });

          yield* play
            .expect(Locator.text('Service analytics indisponible'))
            .toExist();

          yield* play.change(
            Locator.attr('id', 'gift-card-from'),
            '2026-12-20'
          );
          yield* play.change(Locator.attr('id', 'gift-card-to'), '2026-12-10');

          yield* play
            .expect(
              Locator.text(
                'La date de début doit précéder ou égaler la date de fin.'
              )
            )
            .toExist();
          yield* play.expect(Locator.text('maximum 366 jours')).toBeAbsent();

          yield* play.click(
            Locator.make('desktop home nav', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Accueil administration' })
              ).slice(0, 1)
            )
          );
          yield* play.expect(Locator.text('Bonjour David')).toExist();

          yield* play.click(
            Locator.make('desktop gift cards nav', (root) =>
              Locator.all(
                root,
                HtmlLocator.role('button', { name: 'Bons cadeaux' })
              ).slice(0, 1)
            )
          );

          const model = requireModel(play.root.model());

          expect(model.giftCardLoading).toBe(false);
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/gift-cards', {
            overrides: {
              fetchGiftCardAnalytics: () =>
                Effect.fail(
                  new AdminApiError({
                    message: 'Service analytics indisponible',
                    status: 503,
                  })
                ),
            },
          })
        )
      )
    );
  });

  test('out-of-order gift card analytics responses discard stale results', async () => {
    await Effect.runPromise(
      Effect.gen(function* testGiftCardRace() {
        const slowGate = yield* Deferred.make<void>();
        let callIndex = 0;

        const firstCoffret = SAMPLE_GIFT_CARD_ANALYTICS.byCoffret[0];

        if (firstCoffret === undefined) {
          throw new Error('Expected sample coffret');
        }

        const layer = makeTestLayer('/gift-cards', {
          overrides: {
            fetchGiftCardAnalytics: (params) => {
              callIndex += 1;
              const currentCall = callIndex;

              if (currentCall === 2) {
                return Deferred.await(slowGate).pipe(
                  Effect.as({
                    ...SAMPLE_GIFT_CARD_ANALYTICS,
                    byCoffret: [
                      {
                        ...firstCoffret,
                        coffretType: 'Stale 30J Coffret',
                      },
                    ],
                    period: {
                      ...SAMPLE_GIFT_CARD_ANALYTICS.period,
                      from: params.from,
                      to: params.to,
                    },
                  })
                );
              }

              if (currentCall === 3) {
                return Effect.succeed({
                  ...SAMPLE_GIFT_CARD_ANALYTICS,
                  byCoffret: [
                    {
                      ...firstCoffret,
                      coffretType: 'Fresh YTD Coffret',
                    },
                  ],
                  period: {
                    ...SAMPLE_GIFT_CARD_ANALYTICS.period,
                    from: params.from,
                    to: params.to,
                  },
                });
              }

              return Effect.succeed({
                ...SAMPLE_GIFT_CARD_ANALYTICS,
                period: {
                  ...SAMPLE_GIFT_CARD_ANALYTICS.period,
                  from: params.from,
                  to: params.to,
                },
              });
            },
          },
        });

        yield* Effect.scoped(
          Effect.gen(function* driveRace() {
            const play = yield* HtmlPlay.make(AdminApp, {
              route: AdminRoute.GiftCards(),
            });

            yield* play.expect(Locator.text('Coffret Découverte')).toExist();

            yield* play.click(HtmlLocator.role('button', { name: '30 jours' }));
            yield* play.click(HtmlLocator.role('button', { name: 'Année' }));
            yield* play.expect(Locator.text('Fresh YTD Coffret')).toExist();

            yield* Deferred.succeed(slowGate, undefined);
            yield* TestHost.settle;

            yield* play.expect(Locator.text('Fresh YTD Coffret')).toExist();
            yield* play.expect(Locator.text('Stale 30J Coffret')).toBeAbsent();
          })
        ).pipe(Effect.provide(layer));
      })
    );
  });

  test('availability validates filter order and >366-day ranges client-side and tolerates refresh errors after blocking', async () => {
    let fetchCalls = 0;
    let blockCalls = 0;

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testAvailabilityValidation() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Availability(),
          });

          yield* play.expect(Locator.text('Disponibilités')).toExist();
          const initialFetches = fetchCalls;

          yield* play.type(Locator.attr('id', 'filter-from'), '2026-09-20');
          yield* play.type(Locator.attr('id', 'filter-to'), '2026-09-10');

          yield* play
            .expect(
              Locator.text(
                'La date de début doit précéder ou égaler la date de fin.'
              )
            )
            .toExist();
          expect(fetchCalls).toBe(initialFetches + 1);

          yield* play.type(Locator.attr('id', 'range-from'), '2026-01-01');
          yield* play.type(Locator.attr('id', 'range-to'), '2027-06-01');
          yield* play.click(
            HtmlLocator.role('button', { name: 'Bloquer la période' })
          );
          yield* play
            .expect(Locator.text('La période ne doit pas dépasser 366 jours'))
            .toExist();
          expect(blockCalls).toBe(0);

          yield* play.type(Locator.attr('id', 'single-date'), '2026-10-01');
          yield* play.click(HtmlLocator.role('button', { name: 'Bloquer' }));
          yield* play.expect(Locator.text('Date bloquée')).toExist();
          expect(blockCalls).toBe(1);
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/availability', {
            overrides: {
              blockDates: () => {
                blockCalls += 1;

                return Effect.succeed({ count: 1 });
              },
              fetchBlockedDates: () => {
                fetchCalls += 1;

                if (fetchCalls > 2) {
                  return Effect.fail(
                    new AdminApiError({
                      message: 'Refresh indisponible',
                      status: 503,
                    })
                  );
                }

                return Effect.succeed({ blockedDates: [] });
              },
            },
          })
        )
      )
    );
  });

  test('validateAndNormalizeMenuPdf rejects empty or fake PDFs and normalizes valid PDFs missing MIME type', async () => {
    const emptyFile = new File([], 'empty.pdf', { type: 'application/pdf' });
    const emptyRes = await Effect.runPromise(
      validateAndNormalizeMenuPdf(emptyFile)
    );

    expect(emptyRes.file).toBeNull();
    expect(emptyRes.error).toBe('Le fichier PDF est vide');

    const fakePdf = new File(['not a pdf'], 'fake.pdf', { type: '' });
    const fakeRes = await Effect.runPromise(
      validateAndNormalizeMenuPdf(fakePdf)
    );

    expect(fakeRes.file).toBeNull();
    expect(fakeRes.error).toBe('Seuls les fichiers PDF sont acceptés');

    const realPdfNoMime = new File(['%PDF-1.7\nbody'], 'carte.pdf', {
      type: '',
    });
    const normalized = await Effect.runPromise(
      validateAndNormalizeMenuPdf(realPdfNoMime)
    );

    expect(normalized.error).toBeNull();
    expect(normalized.file?.type).toBe('application/pdf');
    expect(normalized.file?.name).toBe('carte.pdf');
  });

  test('Escape does not dismiss a delete confirm modal while deletion is in flight, and menu mutation survives refresh error', async () => {
    await Effect.runPromise(
      Effect.gen(function* testMenuDeleteResilience() {
        const deleteGate = yield* Deferred.make<void>();
        const base = makeSampleBackend();
        let fetchCount = 0;

        const layer = makeTestLayer('/menus', {
          overrides: {
            deleteMenu: (type) =>
              Deferred.await(deleteGate).pipe(
                Effect.andThen(base.deleteMenu(type))
              ),
            fetchMenus: Effect.suspend(() => {
              fetchCount += 1;

              if (fetchCount > 1) {
                return Effect.fail(
                  new AdminApiError({
                    message: 'Refresh indisponible',
                    status: 503,
                  })
                );
              }

              return base.fetchMenus;
            }),
          },
        });

        yield* Effect.scoped(
          Effect.gen(function* driveDelete() {
            const play = yield* HtmlPlay.make(AdminApp, {
              route: AdminRoute.Menus(),
            });

            yield* play.expect(Locator.text('PDF téléchargé')).toExist();
            yield* play.click(
              HtmlLocator.role('button', { name: 'Supprimer' })
            );
            yield* play.click(
              Locator.make('confirm delete button', (root) =>
                Locator.all(
                  root,
                  HtmlLocator.role('button', { name: 'Supprimer' })
                ).slice(1, 2)
              )
            );

            yield* play.press('Escape');
            yield* play.expect(Locator.text('Supprimer le menu')).toExist();

            yield* Deferred.succeed(deleteGate, undefined);
            yield* play.expect(Locator.text('Menu supprimé')).toExist();
            yield* play.expect(Locator.text('PDF téléchargé')).toBeAbsent();
          })
        ).pipe(Effect.provide(layer));
      })
    );
  });

  test('announcement enforces 255-char title limit and rejects whitespace-only HTML paragraphs', async () => {
    let saveCalls = 0;

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testAnnouncementValidation() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Announcement(),
          });

          yield* play.expect(Locator.text('Annonce Popup')).toExist();

          yield* play.type(
            Locator.attr('id', 'announcement-title'),
            'a'.repeat(256)
          );
          yield* play.click(
            HtmlLocator.role('button', { name: 'Enregistrer' })
          );
          yield* play
            .expect(
              Locator.text('Le titre ne doit pas dépasser 255 caractères')
            )
            .toExist();
          expect(saveCalls).toBe(0);

          yield* play.type(Locator.attr('id', 'announcement-title'), 'Valide');
          yield* play.type(
            Locator.attr('id', 'announcement-content'),
            '<p>   </p>'
          );
          yield* play.click(
            HtmlLocator.role('button', { name: 'Enregistrer' })
          );
          yield* play.expect(Locator.text('Le contenu est requis')).toExist();
          expect(saveCalls).toBe(0);
        })
      ).pipe(
        Effect.provide(
          makeTestLayer('/announcement', {
            overrides: {
              updateAnnouncement: (title, content, isActive) => {
                saveCalls += 1;

                return Effect.succeed({
                  content,
                  id: 'a1',
                  isActive,
                  title,
                });
              },
            },
          })
        )
      )
    );
  });

  test('makeLiveAdminBackend surfaces ValidationFailed issue messages from lpst-server', async () => {
    const mockClient = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make((request) =>
        Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            new Response(
              JSON.stringify({
                errors: [
                  { message: 'from must be on or before to', path: ['from'] },
                ],
                status: 400,
                title: 'The request was invalid',
              }),
              { headers: { 'content-type': 'application/json' }, status: 400 }
            )
          )
        )
      )
    );

    const exit = await Effect.runPromiseExit(
      Effect.gen(function* runInvalidBlocked() {
        const backend = yield* makeLiveAdminBackend('https://api.example.test');

        return yield* backend.fetchBlockedDates('2026-09-20', '2026-09-10');
      }).pipe(Effect.provide(mockClient))
    );

    expect(Exit.isFailure(exit)).toBe(true);
    if (Exit.isFailure(exit)) {
      const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause));

      expect(error?.status).toBe(400);
      expect(error?.message).toBe('from must be on or before to');
    }
  });

  test('bookings cells expose keyboard-accessible copy buttons and report clipboard errors honestly', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testBookingsCopyA11y() {
          const play = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Bookings(),
          });

          const copyEmailButton = HtmlLocator.role('button', {
            name: 'Copier alice@example.com',
          });

          yield* play.expect(copyEmailButton).toExist();
          yield* play.click(copyEmailButton);
          yield* play
            .expect(Locator.text('Impossible de copier dans le presse-papiers'))
            .toExist();
        })
      ).pipe(Effect.provide(makeTestLayer('/bookings')))
    );
  });

  test('menus use h2 headings, gift-card chart exposes img/tabpanel roles, and mobile drawer exposes dialog role', async () => {
    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testA11yStructure() {
          const menusPlay = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.Menus(),
          });

          yield* menusPlay
            .expect(HtmlLocator.role('heading', { level: 2, name: 'Menu' }))
            .toExist();

          yield* menusPlay.click(
            HtmlLocator.role('button', { name: 'Ouvrir le menu' })
          );
          yield* menusPlay
            .expect(HtmlLocator.role('dialog', { name: 'Menu de navigation' }))
            .toExist();
          yield* menusPlay.click(
            HtmlLocator.role('button', { name: 'Fermer le menu' })
          );
          yield* menusPlay
            .expect(HtmlLocator.role('dialog', { name: 'Menu de navigation' }))
            .toBeAbsent();
        })
      ).pipe(Effect.provide(makeTestLayer('/menus')))
    );

    await Effect.runPromise(
      Effect.scoped(
        Effect.gen(function* testChartA11y() {
          const chartPlay = yield* HtmlPlay.make(AdminApp, {
            route: AdminRoute.GiftCards(),
          });

          yield* chartPlay.expect(HtmlLocator.role('tabpanel')).toExist();
          yield* chartPlay.expect(HtmlLocator.role('img')).toExist();
        })
      ).pipe(Effect.provide(makeTestLayer('/gift-cards')))
    );
  });

  test('Cloudflare Worker serves existing /assets/* as immutable, returns 404 no-store for missing static assets, and falls back SPA routes to index shell', async () => {
    const cloudflareStyleAssets = {
      fetch: (req: Request) => {
        const { pathname } = new URL(req.url);

        if (pathname === '/') {
          return Promise.resolve(
            new Response('<!doctype html><html><body>admin</body></html>', {
              headers: {
                'cache-control': 'public, max-age=3600',
                'content-type': 'text/html; charset=utf-8',
              },
              status: 200,
            })
          );
        }

        // Mimic Cloudflare auto-trailing-slash redirecting /index.html -> /
        if (pathname === '/index.html') {
          return Promise.resolve(
            new Response(null, {
              headers: { location: '/' },
              status: 307,
            })
          );
        }

        if (pathname === '/assets/index-CURRENT.css') {
          return Promise.resolve(
            new Response('body { color: #2b2622; }', {
              headers: { 'content-type': 'text/css; charset=utf-8' },
              status: 200,
            })
          );
        }

        // Simulate Cloudflare asset-worker attaching _headers even to 404s.
        if (pathname.startsWith('/assets/')) {
          return Promise.resolve(
            new Response('Not found', {
              headers: {
                'cache-control': 'public, max-age=31536000, immutable',
                'content-type': 'text/plain; charset=utf-8',
              },
              status: 404,
            })
          );
        }

        return Promise.resolve(new Response('Not found', { status: 404 }));
      },
    };

    // Existing hashed asset gets 200 + immutable caching + security headers.
    const currentCss = await handleAdminWorkerRequest(
      new Request(
        'https://admin.lepetitsaintthomas.com/assets/index-CURRENT.css'
      ),
      { ASSETS: cloudflareStyleAssets }
    );
    expect(currentCss.status).toBe(200);
    expect(currentCss.headers.get('content-type')).toContain('text/css');
    expect(currentCss.headers.get('cache-control')).toBe(
      'public, max-age=31536000, immutable'
    );
    expect(currentCss.headers.get('x-robots-tag')).toBe('noindex, nofollow');

    // Missing / stale hashed CSS MUST return 404 text/plain + no-store (never 200 HTML, never immutable).
    const staleCss = await handleAdminWorkerRequest(
      new Request(
        'https://admin.lepetitsaintthomas.com/assets/index-OLDHASH.css'
      ),
      { ASSETS: cloudflareStyleAssets }
    );
    expect(staleCss.status).toBe(404);
    expect(staleCss.headers.get('content-type')).toBe(
      'text/plain; charset=utf-8'
    );
    expect(staleCss.headers.get('cache-control')).toBe('no-store');
    expect(staleCss.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(staleCss.headers.get('x-content-type-options')).toBe('nosniff');

    // HEAD on missing asset returns 404 with empty body and no-store.
    const headStaleCss = await handleAdminWorkerRequest(
      new Request(
        'https://admin.lepetitsaintthomas.com/assets/index-OLDHASH.css',
        { method: 'HEAD' }
      ),
      { ASSETS: cloudflareStyleAssets }
    );
    expect(headStaleCss.status).toBe(404);
    expect(headStaleCss.headers.get('cache-control')).toBe('no-store');
    expect(await headStaleCss.text()).toBe('');

    // Missing /logos/* and static file extensions also return 404 text/plain + no-store.
    for (const missingPath of [
      '/logos/missing.svg',
      '/chunk.js',
      '/module.mjs',
      '/bundle.js.map',
      '/photo.webp',
      '/font.woff2',
      '/manifest.json',
      '/sitemap.xml',
      '/notes.txt',
    ]) {
      const res = await handleAdminWorkerRequest(
        new Request(`https://admin.lepetitsaintthomas.com${missingPath}`),
        { ASSETS: cloudflareStyleAssets }
      );
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
      expect(res.headers.get('cache-control')).toBe('no-store');
    }

    // SPA routes fall back cleanly to the HTML shell with private, no-cache, no-store.
    for (const spaPath of ['/menus', '/gift-cards', '/menus/subpath']) {
      const res = await handleAdminWorkerRequest(
        new Request(`https://admin.lepetitsaintthomas.com${spaPath}`),
        { ASSETS: cloudflareStyleAssets }
      );
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(res.headers.get('cache-control')).toBe(
        'private, no-cache, no-store'
      );
      expect(res.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(await res.text()).toContain('admin');
    }

    // Defensive guard: even if upstream ASSETS erroneously returned 200 HTML for /assets/*, convert to 404 no-store.
    const poisonedAssets = {
      fetch: () =>
        Promise.resolve(
          new Response('<!doctype html><html></html>', {
            headers: {
              'cache-control': 'public, max-age=31536000, immutable',
              'content-type': 'text/html; charset=utf-8',
            },
            status: 200,
          })
        ),
    };
    const guarded = await handleAdminWorkerRequest(
      new Request(
        'https://admin.lepetitsaintthomas.com/assets/index-OLDHASH.css'
      ),
      { ASSETS: poisonedAssets }
    );
    expect(guarded.status).toBe(404);
    expect(guarded.headers.get('content-type')).toBe(
      'text/plain; charset=utf-8'
    );
    expect(guarded.headers.get('cache-control')).toBe('no-store');

    // When ASSETS keys directly on /index.html (e.g. htmlHandling: 'none'), SPA fallback still serves it.
    const indexOnlyAssets = {
      fetch: (req: Request) => {
        const { pathname } = new URL(req.url);

        if (pathname === '/index.html') {
          return Promise.resolve(
            new Response('<!doctype html><html><body>shell</body></html>', {
              headers: { 'content-type': 'text/html; charset=utf-8' },
              status: 200,
            })
          );
        }

        return Promise.resolve(new Response('Not found', { status: 404 }));
      },
    };
    const spaFallback = await handleAdminWorkerRequest(
      new Request('https://admin.lepetitsaintthomas.com/gift-cards'),
      { ASSETS: indexOnlyAssets }
    );
    expect(spaFallback.status).toBe(200);
    expect(spaFallback.headers.get('cache-control')).toBe(
      'private, no-cache, no-store'
    );
    expect(await spaFallback.text()).toContain('shell');
  });

  test('makeLiveAdminBackend returns localized French errors on auth network failures instead of raw TypeError strings', async () => {
    const noopHttpClient = Layer.succeed(
      HttpClient.HttpClient,
      HttpClient.make(() => Effect.never)
    );

    const runWithFailingAuth = <A>(
      op: (backend: AdminBackendService) => Effect.Effect<A, AdminApiError>
    ) =>
      Effect.runPromiseExit(
        Effect.gen(function* run() {
          const backend = yield* makeLiveAdminBackend(
            'https://api.example.test',
            { authFetch: failingAuthFetch }
          );

          return yield* op(backend);
        }).pipe(Effect.provide(noopHttpClient))
      );

    const cases: readonly {
      readonly expected: string;
      readonly op: (
        backend: AdminBackendService
      ) => Effect.Effect<unknown, AdminApiError>;
    }[] = [
      {
        expected: 'Erreur lors de la vérification de session',
        op: (backend) => backend.getSession,
      },
      {
        expected: 'Erreur lors de la connexion Google',
        op: (backend) => backend.loginWithGoogle,
      },
      {
        expected: "Erreur lors de la connexion par clé d'accès",
        op: (backend) => backend.loginWithPasskey,
      },
      {
        expected: 'Erreur lors de la déconnexion',
        op: (backend) => backend.logout,
      },
      {
        expected: "Erreur lors de l'enregistrement de la clé d'accès",
        op: (backend) => backend.registerPasskey,
      },
    ];

    for (const testCase of cases) {
      const exit = await runWithFailingAuth(testCase.op);

      expect(Exit.isFailure(exit)).toBe(true);
      if (Exit.isFailure(exit)) {
        const error = Option.getOrUndefined(Cause.findErrorOption(exit.cause));

        expect(error?.message).toBe(testCase.expected);
        expect(error?.message).not.toContain('TypeError');
        expect(error?.message).not.toContain('Failed to fetch');
      }
    }
  });

  test('parsePreviewBlocks decodes named and numeric HTML entities without double-decoding or allowing obfuscated script links', () => {
    const blocks = parsePreviewBlocks(
      [
        '<p>Mets &amp; vins &mdash; &quot;L&#39;été&quot; 20&nbsp;€ &#x2014; &lt;Menu&gt; &amp;lt;brut&amp;gt;</p>',
        '<p><strong>Pain &amp; beurre</strong> et <a href="https://lepetitsaintthomas.com/?a=1&amp;b=2">Carte &amp; tarifs</a></p>',
        '<p><a href="&#106;avascript:alert(1)">Lien bloqué</a></p>',
      ].join('\n')
    );

    expect(blocks).toEqual([
      {
        kind: 'p',
        nodes: [
          {
            kind: 'text',
            text: 'Mets & vins &mdash; "L\'été" 20\u00A0€ — <Menu> &lt;brut&gt;',
          },
        ],
      },
      {
        kind: 'p',
        nodes: [
          { kind: 'strong', text: 'Pain & beurre' },
          { kind: 'text', text: ' et ' },
          {
            href: 'https://lepetitsaintthomas.com/?a=1&b=2',
            kind: 'link',
            text: 'Carte & tarifs',
          },
        ],
      },
      {
        kind: 'p',
        nodes: [{ kind: 'text', text: 'Lien bloqué' }],
      },
    ]);
  });
});
