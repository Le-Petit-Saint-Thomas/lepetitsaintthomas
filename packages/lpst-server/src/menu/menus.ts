import { eq } from 'drizzle-orm';
import { Context, DateTime, Effect, Layer } from 'effect';

import { refuse } from '#app/http.ts';
import type { Refused } from '#app/http.ts';
import { objectKeyFromUrl } from '#menu/object-key.ts';
import { Drizzle } from '#shared/database.ts';
import { menu } from '#shared/schema.ts';
import { Storage } from '#storage/storage.ts';

export type MenuType = (typeof menu.type.enumValues)[number];

/** The menus the restaurant publishes, in the backoffice's order. */
export const MENU_TYPES: readonly {
  readonly name: string;
  readonly type: MenuType;
}[] = [
  { name: 'Menu', type: 'menu' },
  { name: 'À Emporter', type: 'takeaway' },
  { name: 'Saint-Valentin', type: 'valentine_day' },
  { name: 'Noël', type: 'christmas' },
  { name: 'Réveillon du Nouvel An', type: 'new_year_eve' },
];

type Menu = typeof menu.$inferSelect;

export type MenuPlaceholder = {
  readonly createdAt: null;
  readonly id: null;
  readonly isActive: false;
  readonly name: string;
  readonly pdfUrl: null;
  readonly type: MenuType;
  readonly updatedAt: null;
};

export type MenuEntry = Menu | MenuPlaceholder;

const known = (type: string) =>
  Effect.fromNullishOr(MENU_TYPES.find((entry) => entry.type === type)).pipe(
    Effect.mapError(() => refuse(400, { error: 'Invalid menu type' }))
  );

export interface MenusService {
  /** Every menu type, with what is stored for it or an empty placeholder. */
  readonly all: Effect.Effect<readonly MenuEntry[]>;
  /** The menus visitors may read. */
  readonly published: Effect.Effect<readonly Menu[]>;
  readonly publishedOf: (type: string) => Effect.Effect<Menu, Refused>;
  readonly remove: (type: string) => Effect.Effect<void, Refused>;
  /** Stores a new PDF and/or the published flag, creating the menu if needed. */
  readonly save: (
    type: string,
    change: {
      readonly isActive: boolean | undefined;
      readonly pdf: Uint8Array | undefined;
    }
  ) => Effect.Effect<Menu, Refused>;
  readonly toggle: (type: string) => Effect.Effect<Menu, Refused>;
}

export class Menus extends Context.Service<Menus, MenusService>()('lpst-server/menu/Menus') {}

const timestampFromMenuUrl = (pdfUrl: string | null): number | undefined => {
  if (pdfUrl === null) {
    return undefined;
  }

  const match = /\/(?<ts>\d+)\.pdf$/u.exec(pdfUrl);
  const parsed = match?.groups?.['ts'] === undefined ? Number.NaN : Number(match.groups['ts']);

  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

export const MenusLive = Layer.effect(
  Menus,
  Effect.gen(function* MenusLive() {
    const db = yield* Drizzle;
    const storage = yield* Storage;

    const findAll = db.select().from(menu).pipe(Effect.orDie);

    const find = (type: MenuType) =>
      db
        .select()
        .from(menu)
        .where(eq(menu.type, type))
        .pipe(
          Effect.orDie,
          Effect.map((rows) => rows[0])
        );

    const update = (id: string, change: Partial<Menu>) =>
      db
        .update(menu)
        .set(change)
        .where(eq(menu.id, id))
        .returning()
        .pipe(
          Effect.orDie,
          Effect.flatMap((rows) =>
            rows[0] === undefined
              ? Effect.die(new Error('The menu disappeared while it was updated'))
              : Effect.succeed(rows[0])
          )
        );

    // A PDF is deleted only when its URL is this server's; a failure leaves
    // an orphan in the bucket and is logged, never blocking the change.
    const discard = (pdfUrl: string | null) => {
      const key = pdfUrl === null ? undefined : objectKeyFromUrl(pdfUrl, storage.publicBaseUrl);

      return key === undefined
        ? Effect.void
        : storage
            .delete(key)
            .pipe(Effect.catch((error) => Effect.logWarning('Failed to delete a menu PDF', error)));
    };

    return {
      all: findAll.pipe(
        Effect.map((menus) =>
          MENU_TYPES.map(
            ({ name, type }) =>
              menus.find((stored) => stored.type === type) ?? {
                createdAt: null,
                id: null,
                isActive: false,
                name,
                pdfUrl: null,
                type,
                updatedAt: null,
              }
          )
        )
      ),

      published: findAll.pipe(Effect.map((menus) => menus.filter((stored) => stored.isActive))),

      publishedOf: (type) =>
        Effect.gen(function* publishedOf() {
          const entry = yield* known(type);
          const stored = yield* find(entry.type);

          return stored?.isActive === true
            ? stored
            : yield* refuse(404, { error: 'Menu not found or not active' });
        }),

      remove: (type) =>
        Effect.gen(function* remove() {
          const entry = yield* known(type);
          const stored = yield* find(entry.type);

          if (stored === undefined) {
            return yield* refuse(404, { error: 'Menu not found' });
          }

          yield* db.delete(menu).where(eq(menu.id, stored.id)).pipe(Effect.orDie);
          yield* discard(stored.pdfUrl);
          yield* Effect.logInfo('Menu deleted', { type });
        }),

      save: (type, { isActive, pdf }) =>
        Effect.gen(function* save() {
          const entry = yield* known(type);
          const now = yield* DateTime.now;
          const stored = yield* find(entry.type);
          const nowMs = DateTime.toEpochMillis(now);
          const previousTs = timestampFromMenuUrl(stored?.pdfUrl ?? null);
          const uploadTs = previousTs !== undefined && nowMs <= previousTs ? previousTs + 1 : nowMs;

          const pdfUrl =
            pdf === undefined
              ? undefined
              : yield* storage
                  .upload(`menus/${type}/${uploadTs}.pdf`, pdf, 'application/pdf')
                  .pipe(Effect.orDie);

          if (stored === undefined) {
            const [created] = yield* db
              .insert(menu)
              .values({
                isActive: isActive === true,
                name: entry.name,
                pdfUrl: pdfUrl ?? null,
                type: entry.type,
              })
              .returning()
              .pipe(Effect.orDie);

            if (created === undefined) {
              return yield* Effect.die(new Error('The menu was not created'));
            }

            return created;
          }

          const change: Partial<Menu> = { updatedAt: DateTime.toDate(now) };

          if (pdfUrl !== undefined) {
            change.pdfUrl = pdfUrl;
          }

          if (isActive !== undefined) {
            change.isActive = isActive;
          }

          const saved = yield* update(stored.id, change);

          if (pdfUrl !== undefined && stored.pdfUrl !== pdfUrl) {
            yield* discard(stored.pdfUrl);
          }

          yield* Effect.logInfo('Menu updated', {
            hasNewPdf: pdf !== undefined,
            type,
          });

          return saved;
        }),

      toggle: (type) =>
        Effect.gen(function* toggle() {
          const entry = yield* known(type);
          const stored = yield* find(entry.type);

          if (stored === undefined) {
            return yield* refuse(404, {
              error: 'Menu not found. Please upload a PDF first.',
            });
          }

          return yield* update(stored.id, { isActive: !stored.isActive });
        }),
    };
  })
);
