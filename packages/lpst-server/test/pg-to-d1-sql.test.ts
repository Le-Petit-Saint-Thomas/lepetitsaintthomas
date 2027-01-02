import { Database } from 'bun:sqlite';

import { expect, test } from 'vitest';

import {
  createLocalD1Database,
  D1_MAX_BOUND_PARAMETERS,
  execSqlStatements,
  splitSqlStatements,
} from '#shared/local-d1.ts';
import { applyLocalMigrations } from '#shared/migrations.ts';
import { loadTestMigrations } from '#test/app.ts';

import { renderD1ImportSql } from '../scripts/pg-to-d1-sql.ts';

test('renders idempotent D1 SQLite statements from a legacy Postgres export including Better Auth passkeys and GiftCardSequence seeding', async () => {
  const sql = renderD1ImportSql({
    Booking: [
      {
        arrivalDate: '2026-12-05T11:15:00.000Z',
        category: 'RESTAURANT',
        comment: "Anniversaire d'Élodie",
        createdAt: '2026-12-01T10:00:00.000Z',
        email: 'camille@example.com',
        eventLocation: null,
        firstName: 'Camille',
        id: 'booking-1',
        lastName: 'Martin',
        phone: '+33612345678',
        seats: 4,
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    ],
    GiftCard: [
      {
        amount_cents: 16_700,
        coffret_type: 'Coffret Découverte',
        createdAt: '2026-12-03T14:25:43.000Z',
        customerName: 'Gaëtan Dupont',
        dailySequence: 1,
        giftId: 'D03122026-1',
        id: 'gc-1',
        notes: "Note d'envoi papier",
        paper_card_done: true,
        paymentDate: '2026-12-03T14:25:43.000Z',
        status: 'valid',
        updatedAt: '2026-12-03T14:25:43.000Z',
        used: false,
      },
      {
        amount_cents: -14_700,
        coffret_type: null,
        createdAt: '2026-12-03T15:00:00.000Z',
        customerName: 'Claire Martin',
        dailySequence: 2,
        giftId: 'D03122026-2',
        id: 'gc-2',
        notes: null,
        paper_card_done: false,
        paymentDate: '2026-12-03T15:00:00.000Z',
        status: 'refunded',
        updatedAt: '2026-12-03T15:00:00.000Z',
        used: true,
      },
      {
        createdAt: '2026-12-04T10:00:00.000Z',
        customerName: 'Legacy Card',
        dailySequence: 1,
        giftId: 'D04122026-1',
        id: 'gc-3',
        paymentDate: '2026-12-04T10:00:00.000Z',
        updatedAt: '2026-12-04T10:00:00.000Z',
      },
    ],
    Menu: [
      {
        createdAt: '2026-11-01T10:00:00.000Z',
        id: 'menu-1',
        isActive: true,
        name: 'Menu',
        pdfUrl: 'https://assets.lepetitsaintthomas.com/menus/menu/1.pdf',
        type: 'menu',
        updatedAt: '2026-11-01T10:00:00.000Z',
      },
    ],
    passkey: [
      {
        aaguid: '00000000-0000-0000-0000-000000000000',
        backed_up: true,
        counter: 7,
        created_at: '2026-11-15T08:00:00.000Z',
        credential_id: 'cred-abc',
        device_type: 'multiDevice',
        id: 'pk-1',
        name: 'MacBook Pro',
        public_key: 'pub-key-xyz',
        transports: 'internal',
        user_id: 'user-1',
      },
    ],
    user: [
      {
        created_at: '2026-11-10T08:00:00.000Z',
        email: 'chef@lepetitsaintthomas.com',
        email_verified: true,
        id: 'user-1',
        image: null,
        name: 'Chef',
        updated_at: '2026-11-10T08:00:00.000Z',
      },
    ],
  });

  const sqlite = new Database(':memory:');
  const d1 = createLocalD1Database(sqlite);

  try {
    await applyLocalMigrations(d1, loadTestMigrations());

    // Applying the generated SQL twice must succeed idempotently.
    await execSqlStatements(d1, sql);
    await execSqlStatements(d1, sql);

    const bookings = await d1.prepare('SELECT id, comment, seats FROM "Booking"').all();

    expect(bookings.results).toEqual([
      { comment: "Anniversaire d'Élodie", id: 'booking-1', seats: 4 },
    ]);

    const giftCards = await d1
      .prepare(
        'SELECT id, giftId, amount_cents, coffret_type, status, notes, used, paper_card_done FROM "GiftCard" ORDER BY id'
      )
      .all();

    expect(giftCards.results).toEqual([
      {
        amount_cents: 16_700,
        coffret_type: 'Coffret Découverte',
        giftId: 'D03122026-1',
        id: 'gc-1',
        notes: "Note d'envoi papier",
        paper_card_done: 1,
        status: 'valid',
        used: 0,
      },
      {
        amount_cents: -14_700,
        coffret_type: null,
        giftId: 'D03122026-2',
        id: 'gc-2',
        notes: null,
        paper_card_done: 0,
        status: 'refunded',
        used: 1,
      },
      {
        amount_cents: null,
        coffret_type: null,
        giftId: 'D04122026-1',
        id: 'gc-3',
        notes: null,
        paper_card_done: 0,
        status: 'valid',
        used: 0,
      },
    ]);

    const sequences = await d1
      .prepare('SELECT day, sequence FROM "GiftCardSequence" ORDER BY day')
      .all();

    expect(sequences.results).toEqual([
      { day: '2026-12-03', sequence: 2 },
      { day: '2026-12-04', sequence: 1 },
    ]);

    const passkeys = await d1
      .prepare('SELECT id, user_id, backed_up, created_at FROM "passkey"')
      .all();

    expect(passkeys.results).toEqual([
      {
        backed_up: 1,
        created_at: Date.parse('2026-11-15T08:00:00.000Z'),
        id: 'pk-1',
        user_id: 'user-1',
      },
    ]);
  } finally {
    sqlite.close();
  }
});

test('splitSqlStatements preserves comment-preceded statements and semicolons inside string literals, and local D1 enforces the 100-parameter cap', async () => {
  const script = [
    '-- Header comment must not drop the first statement',
    'INSERT INTO "Announcement" ("id", "title", "content", "isActive", "createdAt", "updatedAt")',
    "VALUES ('ann-1', 'Fêtes', 'Bonjour;\nÀ bientôt', 1, 1700000000000, 1700000000000);",
    '/* Block comment */',
    'INSERT INTO "BlockedDate" ("id", "date", "reason", "createdAt", "updatedAt") VALUES (\'bd-1\', \'2026-12-25\', \'Noël; fermé\', 1700000000000, 1700000000000);',
  ].join('\n');

  expect(splitSqlStatements(script)).toHaveLength(2);

  const sqlite = new Database(':memory:');
  const d1 = createLocalD1Database(sqlite);

  try {
    await applyLocalMigrations(d1, loadTestMigrations());
    const executed = await execSqlStatements(d1, script);

    expect(executed.statements).toBe(2);

    const ann = await d1.prepare('SELECT id, content FROM "Announcement"').all();

    expect(ann.results).toEqual([{ content: 'Bonjour;\nÀ bientôt', id: 'ann-1' }]);

    // D1's 100 bound-parameter limit rejects asynchronously.
    const placeholders = Array.from({ length: D1_MAX_BOUND_PARAMETERS + 1 }, () => '?').join(', ');
    const params = Array.from({ length: D1_MAX_BOUND_PARAMETERS + 1 }, (_, i) => i);

    await expect(
      d1
        .prepare(`SELECT 1 WHERE 0 IN (${placeholders})`)
        .bind(...params)
        .all()
    ).rejects.toThrow('too many SQL variables');
  } finally {
    sqlite.close();
  }
});
