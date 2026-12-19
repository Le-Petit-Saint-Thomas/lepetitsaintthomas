// Reusable CLI to backfill historical gift card orders from an exported
// spreadsheet (.xlsx or .csv) into PostgreSQL's "GiftCard" table.
//
// Usage:
//   bun run packages/lpst-server/scripts/backfill-gift-cards.ts --file <path> [--dry-run]
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';

import type { GiftCardStatus } from '#gift-card/analytics.ts';
import { parseGiftCardFile } from '#gift-card/import.ts';
import type { ParsedGiftCardRow } from '#gift-card/import.ts';
import { giftCard } from '#shared/schema.ts';

interface CliOptions {
  readonly dryRun: boolean;
  readonly filePath: string;
}

const BATCH_SIZE = 200;

const parseArgs = (argv: readonly string[]): CliOptions => {
  let filePath = '';
  let dryRun = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';

    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--file') {
      filePath = argv[index + 1] ?? '';
      index += 1;
    } else if (arg.startsWith('--file=')) {
      filePath = arg.slice('--file='.length);
    }
  }

  if (filePath.trim() === '') {
    process.stderr.write(
      'Usage: bun run packages/lpst-server/scripts/backfill-gift-cards.ts --file <path.xlsx|path.csv> [--dry-run]\n'
    );
    process.exit(1);
  }

  return { dryRun, filePath };
};

const chunked = <T>(items: readonly T[], size: number): T[][] => {
  const batches: T[][] = [];

  for (let start = 0; start < items.length; start += size) {
    batches.push(items.slice(start, start + size));
  }

  return batches;
};

const main = async (): Promise<void> => {
  const { dryRun, filePath } = parseArgs(process.argv.slice(2));
  const file = Bun.file(filePath);

  if (!(await file.exists())) {
    process.stderr.write(`File not found: ${filePath}\n`);
    process.exit(1);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const parsed = parseGiftCardFile(filePath, bytes);

  const byStatus: Record<GiftCardStatus, number> = {
    invalid: 0,
    refunded: 0,
    test: 0,
    valid: 0,
  };

  let minDate: string | null = null;
  let maxDate: string | null = null;
  let validVolumeCents = 0;

  for (const row of parsed.rows) {
    byStatus[row.status] += 1;

    if (minDate === null || row.transactionDate < minDate) {
      minDate = row.transactionDate;
    }

    if (maxDate === null || row.transactionDate > maxDate) {
      maxDate = row.transactionDate;
    }

    if (row.status === 'valid' && row.amountCents !== null && row.amountCents > 0) {
      validVolumeCents += row.amountCents;
    }
  }

  process.stdout.write(
    [
      `Parsed ${parsed.rows.length} gift card rows (${parsed.skippedBlank} blank rows skipped)`,
      `Date range: ${minDate ?? '—'} → ${maxDate ?? '—'}`,
      `By status: valid=${byStatus.valid}, refunded=${byStatus.refunded}, invalid=${byStatus.invalid}, test=${byStatus.test}`,
      `Valid volume total: ${(validVolumeCents / 100).toFixed(2)} €`,
      '',
    ].join('\n')
  );

  if (parsed.warnings.length > 0) {
    process.stdout.write(`Warnings (${parsed.warnings.length}):\n`);

    for (const warning of parsed.warnings) {
      process.stdout.write(`  - ${warning}\n`);
    }
  }

  if (dryRun) {
    process.stdout.write('Dry run complete — no database changes written.\n');

    return;
  }

  const databaseUrl = process.env['DATABASE_URL'];

  if (databaseUrl === undefined || databaseUrl.trim() === '') {
    process.stderr.write('DATABASE_URL must be set when running without --dry-run.\n');
    process.exit(1);
  }

  const pool = new Pool({
    application_name: 'lpst-server/backfill-gift-cards',
    connectionString: databaseUrl,
    max: 4,
  });

  try {
    const db = drizzle({ client: pool });
    const now = new Date();
    const dedupedById = new Map<string, ParsedGiftCardRow>();

    for (const row of parsed.rows) {
      dedupedById.set(row.giftId, row);
    }

    const uniqueRows = [...dedupedById.values()];
    const batches = chunked(uniqueRows, BATCH_SIZE);

    await Promise.all(
      batches.map((batch) =>
        db
          .insert(giftCard)
          .values(
            batch.map((row) => ({
              amountCents: row.amountCents,
              coffretType: row.coffretType,
              customerName: row.customerName,
              dailySequence: row.dailySequence,
              giftId: row.giftId,
              notes: row.notes,
              paperCardDone: row.paperCardDone,
              paymentDate: row.paymentDate,
              status: row.status,
              updatedAt: now,
              used: row.used,
            }))
          )
          .onConflictDoUpdate({
            set: {
              amountCents: sql`excluded.amount_cents`,
              coffretType: sql`excluded.coffret_type`,
              notes: sql`excluded.notes`,
              paperCardDone: sql`excluded.paper_card_done`,
              status: sql`excluded.status`,
              updatedAt: sql`excluded."updatedAt"`,
              used: sql`excluded.used`,
            },
            target: giftCard.giftId,
          })
      )
    );

    process.stdout.write(`Upserted ${uniqueRows.length} gift card rows into PostgreSQL.\n`);
  } finally {
    await pool.end();
  }
};

await main();
