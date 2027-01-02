import { deflateRawSync } from 'node:zlib';

import { describe, expect, test } from 'vitest';

import {
  computeGiftCardAnalytics,
  normalizeCoffretType,
  parseAmountToCents,
  resolveAnalyticsWindow,
  toParisDay,
} from '#gift-card/analytics.ts';
import type { GiftCardAnalyticsRecord } from '#gift-card/analytics.ts';
import {
  classifyGiftCardRow,
  extractZipEntries,
  parseCsvGrid,
  parseGiftCardDate,
  parseGiftCardFile,
} from '#gift-card/import.ts';

const encoder = new TextEncoder();

/** Builds a minimal valid ZIP archive in memory (for testing .xlsx parsing). */
const buildZip = (files: Readonly<Record<string, string>>): Uint8Array => {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const [name, content] of Object.entries(files)) {
    const nameBytes = encoder.encode(name);
    const rawBytes = encoder.encode(content);
    const compressed = new Uint8Array(deflateRawSync(rawBytes));

    const local = new Uint8Array(30 + nameBytes.length + compressed.length);
    const localView = new DataView(local.buffer);

    localView.setUint32(0, 0x04_03_4b_50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(8, 8, true);
    localView.setUint32(18, compressed.length, true);
    localView.setUint32(22, rawBytes.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(compressed, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);

    centralView.setUint32(0, 0x02_01_4b_50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(10, 8, true);
    centralView.setUint32(20, compressed.length, true);
    centralView.setUint32(24, rawBytes.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);

  eocdView.setUint32(0, 0x06_05_4b_50, true);
  eocdView.setUint16(8, centralParts.length, true);
  eocdView.setUint16(10, centralParts.length, true);
  eocdView.setUint32(12, centralSize, true);
  eocdView.setUint32(16, offset, true);

  const total = offset + centralSize + eocd.length;
  const archive = new Uint8Array(total);
  let cursor = 0;

  for (const part of [...localParts, ...centralParts, eocd]) {
    archive.set(part, cursor);
    cursor += part.length;
  }

  return archive;
};

describe('gift card analytics helpers', () => {
  test('normalizes coffret variants and falls back to Autre', () => {
    expect(normalizeCoffretType('Coffret Decouverte')).toBe('Coffret Découverte');
    expect(normalizeCoffretType('  coffret   maraichin ')).toBe('Coffret Maraîchin');
    expect(normalizeCoffretType('Coffret Saint Thomas')).toBe('Coffret Saint Thomas');
    expect(normalizeCoffretType('Coffret Sur Mesure')).toBe('Coffret Sur Mesure');
    expect(normalizeCoffretType('Coffret Prestige')).toBe('Coffret Prestige');
    expect(normalizeCoffretType('')).toBe('Autre');
    expect(normalizeCoffretType(null)).toBe('Autre');
  });

  test('parses euro amounts cleanly into integer cents', () => {
    expect(parseAmountToCents(147)).toBe(14_700);
    expect(parseAmountToCents('167.00')).toBe(16_700);
    expect(parseAmountToCents('134,98 €')).toBe(13_498);
    expect(parseAmountToCents('\t110.00')).toBe(11_000);
    expect(parseAmountToCents('-167.00')).toBe(-16_700);
    expect(parseAmountToCents('0.01')).toBe(1);
    expect(parseAmountToCents('')).toBeUndefined();
    expect(parseAmountToCents('abc')).toBeUndefined();
    expect(parseAmountToCents(Number.NaN)).toBeUndefined();
  });

  test('buckets instants into Europe/Paris calendar days', () => {
    // 23:30 UTC in December is 00:30 CET next day in Paris.
    expect(toParisDay(new Date('2026-12-03T23:30:00.000Z'))).toBe('2026-12-04');
    // 22:30 UTC in July is 00:30 CEST next day in Paris.
    expect(toParisDay(new Date('2026-07-10T22:30:00.000Z'))).toBe('2026-07-11');
  });

  test('handles leap-year Feb 29 alignment in both directions', () => {
    const records: GiftCardAnalyticsRecord[] = [
      {
        amountCents: 10_700,
        coffretType: 'Coffret Saint Thomas',
        paymentDate: new Date('2024-02-28T12:00:00.000Z'),
        status: 'valid',
      },
      {
        amountCents: 14_700,
        coffretType: 'Coffret Maraîchin',
        paymentDate: new Date('2024-02-29T12:00:00.000Z'),
        status: 'valid',
      },
      {
        amountCents: 16_700,
        coffretType: 'Coffret Découverte',
        paymentDate: new Date('2023-02-28T12:00:00.000Z'),
        status: 'valid',
      },
      {
        amountCents: 12_000,
        coffretType: 'Coffret Sur Mesure',
        paymentDate: new Date('2025-02-28T12:00:00.000Z'),
        status: 'valid',
      },
    ];

    // Current is leap year (2024) vs non-leap comparison (2023): Feb 29 has compareDate = null.
    const leapCurrent = computeGiftCardAnalytics(
      records,
      resolveAnalyticsWindow('2024-02-28', '2024-03-01', 2023)
    );

    expect(leapCurrent.daily.map((d) => [d.currentDate, d.compareDate])).toEqual([
      ['2024-02-28', '2023-02-28'],
      ['2024-02-29', null],
      ['2024-03-01', '2023-03-01'],
    ]);
    expect(leapCurrent.current.volumeCents).toBe(25_400);
    expect(leapCurrent.comparison.volumeCents).toBe(16_700);
    expect(leapCurrent.daily.at(-1)?.compareCumulativeCents).toBe(16_700);

    // Current is non-leap (2025) vs leap comparison (2024): 2024-02-29 folds into 2024-02-28 slot.
    const leapCompare = computeGiftCardAnalytics(
      records,
      resolveAnalyticsWindow('2025-02-28', '2025-03-01', 2024)
    );

    expect(leapCompare.comparison.count).toBe(2);
    expect(leapCompare.comparison.volumeCents).toBe(25_400);
    expect(leapCompare.daily.at(-1)?.compareCumulativeCents).toBe(25_400);

    // Single-day Feb 29 query aligns to Feb 28 in non-leap comparison year.
    const singleLeapDay = computeGiftCardAnalytics(
      records,
      resolveAnalyticsWindow('2024-02-29', '2024-02-29', 2023)
    );

    expect(singleLeapDay.period.compareFrom).toBe('2023-02-28');
    expect(singleLeapDay.period.compareTo).toBe('2023-02-28');
    expect(singleLeapDay.daily[0]?.compareDate).toBe('2023-02-28');
    expect(singleLeapDay.comparison.volumeCents).toBe(16_700);
  });

  test('does not double-count excluded or unpriced rows when compareYear equals current year', () => {
    const records: GiftCardAnalyticsRecord[] = [
      {
        amountCents: 10_700,
        coffretType: 'Coffret Saint Thomas',
        paymentDate: new Date('2026-12-05T12:00:00.000Z'),
        status: 'valid',
      },
      {
        amountCents: 16_700,
        coffretType: 'Coffret Découverte',
        paymentDate: new Date('2026-12-05T12:00:00.000Z'),
        status: 'refunded',
      },
      {
        amountCents: null,
        coffretType: null,
        paymentDate: new Date('2026-12-05T12:00:00.000Z'),
        status: 'valid',
      },
    ];

    const result = computeGiftCardAnalytics(
      records,
      resolveAnalyticsWindow('2026-12-05', '2026-12-05', 2026)
    );

    expect(result.delta.volumeDeltaCents).toBe(0);
    expect(result.delta.volumeDeltaPct).toBe(0);
    expect(result.meta.excludedInRange).toBe(1);
    expect(result.meta.unpricedInRange).toBe(1);
  });
});

describe('gift card spreadsheet parser and classifier', () => {
  test('parses spreadsheet dates across French, ISO, and Excel serial formats', () => {
    expect(parseGiftCardDate('03 / 12 / 2025')).toBe('2025-12-03');
    expect(parseGiftCardDate('18/12/2026')).toBe('2026-12-18');
    expect(parseGiftCardDate('2026-12-18')).toBe('2026-12-18');
    expect(parseGiftCardDate('45994')).toBe('2025-12-03');
    expect(parseGiftCardDate('31/02/2026')).toBeUndefined();
    expect(parseGiftCardDate('')).toBeUndefined();
  });

  test('classifies refunded, invalid, test, and valid rows accurately', () => {
    expect(
      classifyGiftCardRow({ amountCents: -16_700, customerName: 'Jean Dupont', notes: null })
    ).toBe('refunded');
    expect(
      classifyGiftCardRow({
        amountCents: 16_700,
        customerName: 'Jean Dupont',
        notes: 'erreur, remboursement effectué au client',
      })
    ).toBe('refunded');
    expect(
      classifyGiftCardRow({
        amountCents: 16_700,
        customerName: 'Jean Dupont',
        notes: 'Non Valide',
      })
    ).toBe('invalid');
    expect(
      classifyGiftCardRow({ amountCents: 100, customerName: 'Jean Dupont', notes: null })
    ).toBe('test');
    expect(classifyGiftCardRow({ amountCents: 1, customerName: 'Jean Dupont', notes: null })).toBe(
      'test'
    );
    expect(
      classifyGiftCardRow({ amountCents: 10_000, customerName: 'Test Client', notes: null })
    ).toBe('test');
    expect(
      classifyGiftCardRow({ amountCents: 10_000, customerName: 'Bon sans valeur', notes: null })
    ).toBe('test');
    // A surname containing "test" as a substring (not a standalone word) remains valid.
    expect(
      classifyGiftCardRow({ amountCents: 14_700, customerName: 'Claire Testard', notes: null })
    ).toBe('valid');
  });

  test('parses semicolon CSV with BOM, quoted notes, and status classification', () => {
    const csv = [
      '\uFEFFID;Nom;Prénom;Type de Coffret;Montant;Date de transaction;Date de validité;Utilisé;Carton papier réalisé;Colonne 1',
      'D03122025-1;Dupont;Alice;Coffret Decouverte;167.00;03 / 12 / 2025;03 / 12 / 2026;Oui;Non;',
      'D04122025-2;Martin;Paul;Coffret Maraichin;"-167.00";04 / 12 / 2025;04 / 12 / 2026;Non;Oui;"erreur, remboursement"',
      'D05122025-1;Demo;Test;Coffret Sur Mesure;0.01;05 / 12 / 2025;05 / 12 / 2026;Non;Non;',
      ';;;;;;;;;',
    ].join('\n');

    expect(parseCsvGrid(csv)).toHaveLength(5);

    const parsed = parseGiftCardFile('export.csv', encoder.encode(csv));

    expect(parsed.warnings).toEqual([]);
    expect(parsed.skippedBlank).toBe(1);
    expect(parsed.rows).toHaveLength(3);
    expect(parsed.rows[0]).toMatchObject({
      amountCents: 16_700,
      coffretType: 'Coffret Découverte',
      customerName: 'Alice Dupont',
      dailySequence: 1,
      giftId: 'D03122025-1',
      notes: null,
      paperCardDone: false,
      status: 'valid',
      transactionDate: '2025-12-03',
      used: true,
    });
    expect(parsed.rows[1]).toMatchObject({
      amountCents: -16_700,
      coffretType: 'Coffret Maraîchin',
      dailySequence: 2,
      notes: 'erreur, remboursement',
      paperCardDone: true,
      status: 'refunded',
      used: false,
    });
    expect(parsed.rows[2]).toMatchObject({
      amountCents: 1,
      status: 'test',
    });
  });

  test('parses an .xlsx archive (shared strings + numeric cells + commande sheet)', () => {
    const xlsx = buildZip({
      'xl/_rels/workbook.xml.rels':
        '<?xml version="1.0"?><Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/sharedStrings.xml':
        '<?xml version="1.0"?><sst>' +
        '<si><t>ID</t></si>' +
        '<si><t>Nom</t></si>' +
        '<si><t>Prénom</t></si>' +
        '<si><t>Type de Coffret</t></si>' +
        '<si><t>Montant</t></si>' +
        '<si><t>Date de transaction</t></si>' +
        '<si><t>Date de validité</t></si>' +
        '<si><t>Utilisé</t></si>' +
        '<si><t>Carton papier réalisé</t></si>' +
        '<si><t>Colonne 1</t></si>' +
        '<si><t>D512027</t></si>' +
        '<si><t>Durand</t></si>' +
        '<si><t>Camille</t></si>' +
        '<si><t>Coffret Decouverte</t></si>' +
        '<si><t>03 / 12 / 2025</t></si>' +
        '<si><t>Non</t></si>' +
        '<si><t>Oui</t></si>' +
        '<si><t>non valide</t></si>' +
        '</sst>',
      'xl/workbook.xml':
        '<?xml version="1.0"?><workbook><sheets><sheet name="commande" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/worksheets/sheet1.xml':
        '<?xml version="1.0"?><worksheet><sheetData>' +
        '<row r="1">' +
        '<c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c>' +
        '<c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c><c r="F1" t="s"><v>5</v></c>' +
        '<c r="G1" t="s"><v>6</v></c><c r="H1" t="s"><v>7</v></c><c r="I1" t="s"><v>8</v></c>' +
        '<c r="J1" t="s"><v>9</v></c>' +
        '</row>' +
        '<row r="2">' +
        '<c r="A2" t="s"><v>10</v></c><c r="B2" t="s"><v>11</v></c><c r="C2" t="s"><v>12</v></c>' +
        '<c r="D2" t="s"><v>13</v></c><c r="E2"><v>167</v></c><c r="F2" t="s"><v>14</v></c>' +
        '<c r="H2" t="s"><v>16</v></c><c r="I2" t="s"><v>15</v></c>' +
        '</row>' +
        '<row r="3">' +
        '<c r="A3" t="inlineStr"><is><t>D999999</t></is></c><c r="B3" t="s"><v>11</v></c><c r="C3" t="s"><v>12</v></c>' +
        '<c r="D3" t="s"><v>13</v></c><c r="E3"><v>167</v></c><c r="F3" t="s"><v>14</v></c>' +
        '<c r="H3" t="s"><v>15</v></c><c r="I3" t="s"><v>15</v></c><c r="J3" t="s"><v>17</v></c>' +
        '</row>' +
        '</sheetData></worksheet>',
    });

    const parsed = parseGiftCardFile('inventaire.xlsx', xlsx);

    expect(parsed.warnings).toEqual([]);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toMatchObject({
      amountCents: 16_700,
      coffretType: 'Coffret Découverte',
      customerName: 'Camille Durand',
      dailySequence: 1,
      giftId: 'D512027',
      paperCardDone: false,
      status: 'valid',
      transactionDate: '2025-12-03',
      used: true,
    });
    expect(parsed.rows[1]).toMatchObject({
      dailySequence: 2,
      giftId: 'D999999',
      notes: 'non valide',
      status: 'invalid',
    });
  });

  test('rejects truncated or out-of-bounds ZIP archives cleanly', () => {
    const valid = buildZip({ 'xl/workbook.xml': '<workbook/>' });
    const truncated = valid.slice(0, valid.byteLength - 10);

    expect(() => extractZipEntries(truncated)).toThrow('Invalid ZIP archive');

    const badCentralDir = new Uint8Array(22);
    const view = new DataView(badCentralDir.buffer);

    view.setUint32(0, 0x06_05_4b_50, true);
    view.setUint32(12, 9999, true);
    view.setUint32(16, 0, true);

    expect(() => extractZipEntries(badCentralDir)).toThrow(
      'Invalid ZIP archive: central directory exceeds archive bounds'
    );
  });
});
