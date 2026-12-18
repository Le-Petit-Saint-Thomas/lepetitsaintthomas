import { Database } from 'bun:sqlite';

import { expect, test } from 'vitest';

import { createLocalD1Database, execSqlStatements } from '#shared/local-d1.ts';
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
        createdAt: '2026-12-03T14:25:43.000Z',
        customerName: 'Gaëtan Dupont',
        dailySequence: 1,
        giftId: 'D03122026-1',
        id: 'gc-1',
        paymentDate: '2026-12-03T14:25:43.000Z',
        updatedAt: '2026-12-03T14:25:43.000Z',
      },
      {
        createdAt: '2026-12-03T15:00:00.000Z',
        customerName: 'Claire Martin',
        dailySequence: 2,
        giftId: 'D03122026-2',
        id: 'gc-2',
        paymentDate: '2026-12-03T15:00:00.000Z',
        updatedAt: '2026-12-03T15:00:00.000Z',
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

    const sequences = await d1.prepare('SELECT day, sequence FROM "GiftCardSequence"').all();

    expect(sequences.results).toEqual([{ day: '2026-12-03', sequence: 2 }]);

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
