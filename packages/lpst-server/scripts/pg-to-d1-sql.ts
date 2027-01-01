// Converts a JSON export of the legacy Hetzner PostgreSQL database into an
// idempotent Cloudflare D1 (SQLite) SQL seed script, including Better Auth
// users/accounts/passkeys, all GiftCard analytics columns (amount_cents,
// coffret_type, status, notes, used, paper_card_done), and seeding
// `GiftCardSequence` from existing cards.
//
// Usage:
//   bun packages/lpst-server/scripts/pg-to-d1-sql.ts <export.json> > d1-import.sql
//   wrangler d1 execute lpst-db-prod --remote --file=d1-import.sql
//
// Export legacy Postgres tables with:
//   psql "$DATABASE_URL" -At -c "SELECT json_build_object(
//     'Booking', COALESCE((SELECT json_agg(t) FROM \"Booking\" t), '[]'::json),
//     'NewsletterSubscription', COALESCE((SELECT json_agg(t) FROM \"NewsletterSubscription\" t), '[]'::json),
//     'GiftCard', COALESCE((SELECT json_agg(t) FROM \"GiftCard\" t), '[]'::json),
//     'Menu', COALESCE((SELECT json_agg(t) FROM \"Menu\" t), '[]'::json),
//     'Announcement', COALESCE((SELECT json_agg(t) FROM \"Announcement\" t), '[]'::json),
//     'BlockedDate', COALESCE((SELECT json_agg(t) FROM \"BlockedDate\" t), '[]'::json),
//     'user', COALESCE((SELECT json_agg(t) FROM auth.\"user\" t), '[]'::json),
//     'account', COALESCE((SELECT json_agg(t) FROM auth.account t), '[]'::json),
//     'passkey', COALESCE((SELECT json_agg(t) FROM auth.passkey t), '[]'::json),
//     'session', COALESCE((SELECT json_agg(t) FROM auth.session t), '[]'::json),
//     'verification', COALESCE((SELECT json_agg(t) FROM auth.verification t), '[]'::json)
//   );" > pg-export.json
import { readFileSync } from 'node:fs';

import { DateTime, Schema } from 'effect';

const PgCellSchema = Schema.NullOr(Schema.Union([Schema.String, Schema.Number, Schema.Boolean]));
const PgRowSchema = Schema.Record(Schema.String, Schema.UndefinedOr(PgCellSchema));
const LegacyPostgresExportSchema = Schema.Struct({
  Announcement: Schema.optional(Schema.Array(PgRowSchema)),
  BlockedDate: Schema.optional(Schema.Array(PgRowSchema)),
  Booking: Schema.optional(Schema.Array(PgRowSchema)),
  GiftCard: Schema.optional(Schema.Array(PgRowSchema)),
  Menu: Schema.optional(Schema.Array(PgRowSchema)),
  NewsletterSubscription: Schema.optional(Schema.Array(PgRowSchema)),
  account: Schema.optional(Schema.Array(PgRowSchema)),
  passkey: Schema.optional(Schema.Array(PgRowSchema)),
  session: Schema.optional(Schema.Array(PgRowSchema)),
  user: Schema.optional(Schema.Array(PgRowSchema)),
  verification: Schema.optional(Schema.Array(PgRowSchema)),
});

export type PgCell = typeof PgCellSchema.Type;
export type LegacyPostgresExport = typeof LegacyPostgresExportSchema.Type;

const isString = (value: PgCell | undefined): value is string => typeof value === 'string';
const isNumber = (value: PgCell | undefined): value is number => typeof value === 'number';

const quoteSqlString = (value: string): string => `'${value.replaceAll("'", "''")}'`;

const toEpochMs = (value: PgCell | undefined): number | null => {
  if (value === null || value === undefined) {
    return null;
  }

  if (isNumber(value) && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  if (isString(value)) {
    const parsed = Date.parse(value);

    if (!Number.isNaN(parsed)) {
      return parsed;
    }
  }

  throw new TypeError(`Invalid timestamp value in Postgres export: ${String(value)}`);
};

const toSqliteLiteral = (
  value: PgCell | undefined,
  kind: 'text' | 'integer' | 'boolean' | 'timestamp_ms'
): string => {
  if (value === null || value === undefined) {
    return 'NULL';
  }

  if (kind === 'timestamp_ms') {
    const ms = toEpochMs(value);

    return ms === null ? 'NULL' : String(ms);
  }

  if (kind === 'boolean') {
    return value === true || value === 1 || value === 't' || value === 'true' ? '1' : '0';
  }

  if (kind === 'integer') {
    const num = Number(value);

    if (!Number.isFinite(num)) {
      throw new TypeError(`Invalid integer value in Postgres export: ${String(value)}`);
    }

    return String(Math.trunc(num));
  }

  return quoteSqlString(String(value));
};

type ColumnKind = 'text' | 'integer' | 'boolean' | 'timestamp_ms';

type ColumnSpec = readonly [name: string, kind: ColumnKind, fallback?: PgCell];

const TABLE_SPECS: readonly (readonly [
  table: keyof LegacyPostgresExport,
  columns: readonly ColumnSpec[],
])[] = [
  [
    'Booking',
    [
      ['id', 'text'],
      ['firstName', 'text'],
      ['lastName', 'text'],
      ['email', 'text'],
      ['phone', 'text'],
      ['seats', 'integer'],
      ['arrivalDate', 'timestamp_ms'],
      ['comment', 'text'],
      ['category', 'text'],
      ['createdAt', 'timestamp_ms'],
      ['updatedAt', 'timestamp_ms'],
      ['eventLocation', 'text'],
    ],
  ],
  [
    'NewsletterSubscription',
    [
      ['id', 'text'],
      ['email', 'text'],
      ['createdAt', 'timestamp_ms'],
      ['updatedAt', 'timestamp_ms'],
    ],
  ],
  [
    'GiftCard',
    [
      ['id', 'text'],
      ['giftId', 'text'],
      ['paymentDate', 'timestamp_ms'],
      ['customerName', 'text'],
      ['dailySequence', 'integer'],
      ['amount_cents', 'integer'],
      ['coffret_type', 'text'],
      ['status', 'text', 'valid'],
      ['notes', 'text'],
      ['used', 'boolean', false],
      ['paper_card_done', 'boolean', false],
      ['createdAt', 'timestamp_ms'],
      ['updatedAt', 'timestamp_ms'],
    ],
  ],
  [
    'Menu',
    [
      ['id', 'text'],
      ['type', 'text'],
      ['name', 'text'],
      ['isActive', 'boolean'],
      ['pdfUrl', 'text'],
      ['createdAt', 'timestamp_ms'],
      ['updatedAt', 'timestamp_ms'],
    ],
  ],
  [
    'Announcement',
    [
      ['id', 'text'],
      ['title', 'text'],
      ['content', 'text'],
      ['isActive', 'boolean'],
      ['createdAt', 'timestamp_ms'],
      ['updatedAt', 'timestamp_ms'],
    ],
  ],
  [
    'BlockedDate',
    [
      ['id', 'text'],
      ['date', 'text'],
      ['reason', 'text'],
      ['createdAt', 'timestamp_ms'],
      ['updatedAt', 'timestamp_ms'],
    ],
  ],
  [
    'user',
    [
      ['id', 'text'],
      ['name', 'text'],
      ['email', 'text'],
      ['email_verified', 'boolean'],
      ['image', 'text'],
      ['created_at', 'timestamp_ms'],
      ['updated_at', 'timestamp_ms'],
    ],
  ],
  [
    'account',
    [
      ['id', 'text'],
      ['account_id', 'text'],
      ['provider_id', 'text'],
      ['user_id', 'text'],
      ['access_token', 'text'],
      ['refresh_token', 'text'],
      ['id_token', 'text'],
      ['access_token_expires_at', 'timestamp_ms'],
      ['refresh_token_expires_at', 'timestamp_ms'],
      ['scope', 'text'],
      ['password', 'text'],
      ['created_at', 'timestamp_ms'],
      ['updated_at', 'timestamp_ms'],
    ],
  ],
  [
    'passkey',
    [
      ['id', 'text'],
      ['name', 'text'],
      ['public_key', 'text'],
      ['user_id', 'text'],
      ['credential_id', 'text'],
      ['counter', 'integer'],
      ['device_type', 'text'],
      ['backed_up', 'boolean'],
      ['transports', 'text'],
      ['created_at', 'timestamp_ms'],
      ['aaguid', 'text'],
    ],
  ],
  [
    'session',
    [
      ['id', 'text'],
      ['expires_at', 'timestamp_ms'],
      ['token', 'text'],
      ['created_at', 'timestamp_ms'],
      ['updated_at', 'timestamp_ms'],
      ['ip_address', 'text'],
      ['user_agent', 'text'],
      ['user_id', 'text'],
    ],
  ],
  [
    'verification',
    [
      ['id', 'text'],
      ['identifier', 'text'],
      ['value', 'text'],
      ['expires_at', 'timestamp_ms'],
      ['created_at', 'timestamp_ms'],
      ['updated_at', 'timestamp_ms'],
    ],
  ],
];

/** Converts a Postgres JSON export into idempotent D1 SQLite statements. */
export const renderD1ImportSql = (exported: LegacyPostgresExport): string => {
  const lines: string[] = [
    '-- Generated by packages/lpst-server/scripts/pg-to-d1-sql.ts',
    'PRAGMA foreign_keys = OFF;',
  ];

  for (const [table, columns] of TABLE_SPECS) {
    const rows = exported[table] ?? [];
    const columnList = columns.map(([name]) => `"${name}"`).join(', ');

    for (const row of rows) {
      const values = columns
        .map(([name, kind, fallback]) => {
          const cell = row[name];

          return toSqliteLiteral(cell === null || cell === undefined ? fallback : cell, kind);
        })
        .join(', ');

      lines.push(`INSERT OR IGNORE INTO "${table}" (${columnList}) VALUES (${values});`);
    }
  }

  // Seed GiftCardSequence from existing GiftCard rows so future issuance
  // continues cleanly without colliding on GiftCard_giftId_key.
  const maxByDay = new Map<string, number>();

  for (const row of exported.GiftCard ?? []) {
    const ms = toEpochMs(row['paymentDate']);
    const seq = Number(row['dailySequence']);

    if (ms !== null && Number.isFinite(seq)) {
      const day = DateTime.formatIsoDateUtc(DateTime.makeUnsafe(ms));
      const prev = maxByDay.get(day) ?? 0;

      if (seq > prev) {
        maxByDay.set(day, Math.trunc(seq));
      }
    }
  }

  for (const [day, sequence] of [...maxByDay.entries()].toSorted(([a], [b]) =>
    a.localeCompare(b)
  )) {
    lines.push(
      `INSERT INTO "GiftCardSequence" ("day", "sequence") VALUES (${quoteSqlString(day)}, ${sequence}) ON CONFLICT("day") DO UPDATE SET "sequence" = MAX("sequence", excluded."sequence");`
    );
  }

  lines.push('PRAGMA foreign_keys = ON;');

  return `${lines.join('\n')}\n`;
};

const decodeLegacyExport = Schema.decodeUnknownSync(
  Schema.fromJsonString(LegacyPostgresExportSchema)
);

if (import.meta.main) {
  const [inputPath] = process.argv.slice(2);

  if (inputPath === undefined || inputPath === '') {
    process.stderr.write('Usage: bun packages/lpst-server/scripts/pg-to-d1-sql.ts <export.json>\n');
    process.exit(1);
  }

  const parsed = decodeLegacyExport(readFileSync(inputPath, 'utf-8'));

  process.stdout.write(renderD1ImportSql(parsed));
}
