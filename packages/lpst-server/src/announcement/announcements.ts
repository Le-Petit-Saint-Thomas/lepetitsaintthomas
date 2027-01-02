import { desc, eq } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';

import { isJsonString, refuse } from '#app/http.ts';
import type { JsonObject, Refused } from '#app/http.ts';
import { Drizzle } from '#shared/database.ts';
import { announcement } from '#shared/schema.ts';

type Announcement = typeof announcement.$inferSelect;

export interface AnnouncementsService {
  /** The announcement the backoffice edits: there is one, the newest. */
  readonly current: Effect.Effect<Announcement | undefined>;
  /** What visitors see: the active announcement, if any. */
  readonly published: Effect.Effect<Announcement | undefined>;
  readonly save: (body: JsonObject) => Effect.Effect<Announcement, Refused>;
  readonly toggle: Effect.Effect<Announcement, Refused>;
}

/** The banner the restaurant's site shows to its visitors. */
export class Announcements extends Context.Service<Announcements, AnnouncementsService>()(
  'lpst-server/announcement/Announcements'
) {}

const saved = (rows: readonly Announcement[]) =>
  rows[0] === undefined
    ? Effect.die(new Error('The announcement was not saved'))
    : Effect.logInfo('Announcement saved', {
        id: rows[0].id,
        isActive: rows[0].isActive,
      }).pipe(Effect.as(rows[0]));

export const AnnouncementsLive = Layer.effect(
  Announcements,
  Effect.gen(function* AnnouncementsLive() {
    const db = yield* Drizzle;

    const current = db
      .select()
      .from(announcement)
      .orderBy(desc(announcement.createdAt))
      .limit(1)
      .pipe(
        Effect.orDie,
        Effect.map((rows) => rows[0])
      );

    return {
      current,

      published: db
        .select()
        .from(announcement)
        .where(eq(announcement.isActive, true))
        .orderBy(desc(announcement.updatedAt))
        .limit(1)
        .pipe(
          Effect.orDie,
          Effect.map((rows) => rows[0])
        ),

      save: ({ content, isActive, title }) =>
        Effect.gen(function* save() {
          if (
            !isJsonString(title) ||
            !isJsonString(content) ||
            title.trim() === '' ||
            content.trim() === ''
          ) {
            return yield* refuse(400, {
              error: 'Title and content are required',
            });
          }

          if (title.length > 255) {
            return yield* refuse(400, { error: 'Title is too long' });
          }

          const change = { content, isActive: isActive === true, title };
          const existing = yield* current;

          return yield* (
            existing === undefined
              ? db.insert(announcement).values(change).returning()
              : db
                  .update(announcement)
                  .set(change)
                  .where(eq(announcement.id, existing.id))
                  .returning()
          ).pipe(Effect.orDie, Effect.flatMap(saved));
        }),

      toggle: Effect.gen(function* toggle() {
        const existing = yield* current;

        if (existing === undefined) {
          return yield* refuse(404, {
            error: 'No announcement found. Please create one first.',
          });
        }

        return yield* db
          .update(announcement)
          .set({ isActive: !existing.isActive })
          .where(eq(announcement.id, existing.id))
          .returning()
          .pipe(Effect.orDie, Effect.flatMap(saved));
      }),
    };
  })
);
