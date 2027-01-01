// Zero-dependency parser and classifier for historical gift card spreadsheets
// ("Inventaire commande bon cadeau" exported as .xlsx or .csv).
import { inflateRawSync } from 'node:zlib';

import { DateTime } from 'effect';

import { normalizeCoffretType, normalizeKey, parseAmountToCents } from '#gift-card/analytics.ts';
import type { GiftCardStatus } from '#gift-card/analytics.ts';
import { isCalendarDate } from '#shared/fields.ts';

export interface ParsedGiftCardRow {
  readonly amountCents: number | null;
  readonly coffretType: string | null;
  readonly customerName: string;
  readonly dailySequence: number;
  readonly giftId: string;
  readonly notes: string | null;
  readonly paperCardDone: boolean;
  readonly paymentDate: Date;
  readonly status: GiftCardStatus;
  readonly transactionDate: string;
  readonly used: boolean;
}

export interface ParsedGiftCardImport {
  readonly rows: readonly ParsedGiftCardRow[];
  readonly skippedBlank: number;
  readonly warnings: readonly string[];
}

const textDecoder = new TextDecoder('utf-8');

const XML_ENTITIES = new Map<string, string>([
  ['amp', '&'],
  ['apos', "'"],
  ['gt', '>'],
  ['lt', '<'],
  ['quot', '"'],
]);

const decodeXmlEntities = (value: string): string =>
  value.replaceAll(
    /&(?<entity>#x[0-9a-fA-F]+|#\d+|amp|apos|gt|lt|quot);/gu,
    (match, token: string) => {
      if (token.startsWith('#x') || token.startsWith('#X')) {
        const code = Number.parseInt(token.slice(2), 16);

        return Number.isInteger(code) && code >= 0 && code <= 0x10_ff_ff
          ? String.fromCodePoint(code)
          : match;
      }

      if (token.startsWith('#')) {
        const code = Number(token.slice(1));

        return Number.isInteger(code) && code >= 0 && code <= 0x10_ff_ff
          ? String.fromCodePoint(code)
          : match;
      }

      return XML_ENTITIES.get(token) ?? match;
    }
  );

/**
 * Extracts entries from a ZIP archive (STORED or DEFLATE) using only Node's
 * built-in `zlib.inflateRawSync` so .xlsx imports need no external packages.
 */
export const extractZipEntries = (data: Uint8Array): Map<string, Uint8Array> => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const minEocdOffset = Math.max(0, data.byteLength - 65_557);
  let eocdOffset = -1;

  for (let offset = data.byteLength - 22; offset >= minEocdOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06_05_4b_50) {
      eocdOffset = offset;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP archive: missing end-of-central-directory record');
  }

  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);
  const centralDirEnd = centralDirOffset + centralDirSize;

  if (centralDirEnd > data.byteLength) {
    throw new Error('Invalid ZIP archive: central directory exceeds archive bounds');
  }

  const entries = new Map<string, Uint8Array>();

  let cursor = centralDirOffset;

  while (cursor < centralDirEnd) {
    if (cursor + 46 > centralDirEnd || view.getUint32(cursor, true) !== 0x02_01_4b_50) {
      throw new Error('Invalid ZIP archive: corrupt central directory header');
    }

    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    if (cursor + 46 + nameLength + extraLength + commentLength > centralDirEnd) {
      throw new Error('Invalid ZIP archive: truncated central directory entry');
    }

    const name = textDecoder.decode(data.subarray(cursor + 46, cursor + 46 + nameLength));

    cursor += 46 + nameLength + extraLength + commentLength;

    if (name.endsWith('/')) {
      continue;
    }

    if (
      localHeaderOffset + 30 > data.byteLength ||
      view.getUint32(localHeaderOffset, true) !== 0x04_03_4b_50
    ) {
      throw new Error(`Invalid ZIP archive: missing local header for ${name}`);
    }

    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const payloadStart = localHeaderOffset + 30 + localNameLen + localExtraLen;

    if (payloadStart + compressedSize > data.byteLength) {
      throw new Error(`Invalid ZIP archive: truncated entry payload for ${name}`);
    }

    const payload = data.subarray(payloadStart, payloadStart + compressedSize);

    if (compressionMethod === 0) {
      entries.set(name, payload);
    } else if (compressionMethod === 8) {
      entries.set(name, new Uint8Array(inflateRawSync(payload)));
    } else {
      throw new Error(`Unsupported ZIP compression method ${compressionMethod} for ${name}`);
    }
  }

  return entries;
};

const readXmlAttributes = (tag: string): Map<string, string> => {
  const attrs = new Map<string, string>();

  for (const match of tag.matchAll(/(?<name>[\w:-]+)="(?<value>[^"]*)"/gu)) {
    const name = match.groups?.['name'];
    const value = match.groups?.['value'];

    if (name !== undefined && value !== undefined) {
      attrs.set(name, decodeXmlEntities(value));
    }
  }

  return attrs;
};

const extractTextNodes = (fragment: string): string => {
  const parts: string[] = [];

  for (const match of fragment.matchAll(/<t(?:\s[^>]*)?>(?<text>[\s\S]*?)<\/t>/gu)) {
    parts.push(decodeXmlEntities(match.groups?.['text'] ?? ''));
  }

  return parts.join('');
};

const parseSharedStrings = (xml: string): string[] => {
  const strings: string[] = [];

  for (const match of xml.matchAll(/<si(?:\s[^>]*)?>(?<body>[\s\S]*?)<\/si>/gu)) {
    strings.push(extractTextNodes(match.groups?.['body'] ?? ''));
  }

  return strings;
};

const resolveCommandeSheetPath = (entries: Map<string, Uint8Array>): string => {
  const workbookBytes = entries.get('xl/workbook.xml');
  const relsBytes = entries.get('xl/_rels/workbook.xml.rels');

  if (workbookBytes !== undefined && relsBytes !== undefined) {
    const workbookXml = textDecoder.decode(workbookBytes);
    const relsXml = textDecoder.decode(relsBytes);
    const targetsById = new Map<string, string>();

    for (const match of relsXml.matchAll(/<Relationship\s+(?<attrs>[^>]*?)\/>/gu)) {
      const attrs = readXmlAttributes(match.groups?.['attrs'] ?? '');
      const id = attrs.get('Id');
      const target = attrs.get('Target');

      if (id !== undefined && target !== undefined) {
        const normalized = target.startsWith('/') ? target.slice(1) : `xl/${target}`;

        targetsById.set(id, normalized);
      }
    }

    let firstPath: string | undefined;

    for (const match of workbookXml.matchAll(/<sheet\s+(?<attrs>[^>]*?)\/>/gu)) {
      const attrs = readXmlAttributes(match.groups?.['attrs'] ?? '');
      const name = attrs.get('name') ?? '';
      const relId = attrs.get('r:id');
      const target = relId === undefined ? undefined : targetsById.get(relId);

      if (target !== undefined) {
        firstPath ??= target;

        if (normalizeKey(name) === 'commande') {
          return target;
        }
      }
    }

    if (firstPath !== undefined) {
      return firstPath;
    }
  }

  return 'xl/worksheets/sheet1.xml';
};

const columnLettersToIndex = (letters: string): number => {
  let index = 0;

  for (const ch of letters.toUpperCase()) {
    index = index * 26 + ((ch.codePointAt(0) ?? 64) - 64);
  }

  return index - 1;
};

const parseXlsxGrid = (data: Uint8Array): string[][] => {
  const entries = extractZipEntries(data);
  const sharedStringsBytes = entries.get('xl/sharedStrings.xml');

  const sharedStrings =
    sharedStringsBytes === undefined
      ? []
      : parseSharedStrings(textDecoder.decode(sharedStringsBytes));

  const sheetPath = resolveCommandeSheetPath(entries);
  const sheetBytes = entries.get(sheetPath);

  if (sheetBytes === undefined) {
    throw new Error(`Worksheet ${sheetPath} not found in .xlsx archive`);
  }

  const sheetXml = textDecoder.decode(sheetBytes);
  const rows: string[][] = [];

  for (const rowMatch of sheetXml.matchAll(/<row(?:\s[^>]*)?>(?<body>[\s\S]*?)<\/row>/gu)) {
    const rowBody = rowMatch.groups?.['body'] ?? '';
    const cells: string[] = [];

    for (const cellMatch of rowBody.matchAll(
      /<c\s+(?<attrs>[^>]*?)(?:\/>|>(?<inner>[\s\S]*?)<\/c>)/gu
    )) {
      const attrs = readXmlAttributes(cellMatch.groups?.['attrs'] ?? '');
      const inner = cellMatch.groups?.['inner'] ?? '';
      const ref = attrs.get('r') ?? '';
      const colLetters = /^[A-Za-z]+/u.exec(ref)?.[0];

      if (colLetters === undefined) {
        continue;
      }

      const colIndex = columnLettersToIndex(colLetters);
      const cellType = attrs.get('t');
      let value = '';

      if (cellType === 'inlineStr') {
        value = extractTextNodes(inner);
      } else {
        const valueMatch = /<v(?:\s[^>]*)?>(?<val>[\s\S]*?)<\/v>/u.exec(inner);
        const rawVal = valueMatch?.groups?.['val'];

        if (rawVal !== undefined) {
          value =
            cellType === 's' ? (sharedStrings[Number(rawVal)] ?? '') : decodeXmlEntities(rawVal);
        }
      }

      while (cells.length <= colIndex) {
        cells.push('');
      }

      cells[colIndex] = value;
    }

    rows.push(cells);
  }

  return rows;
};

const detectCsvDelimiter = (text: string): ',' | ';' => {
  const firstLine = text.split(/\r?\n/u, 1)[0] ?? '';
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;

  for (const ch of firstLine) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ',') {
        commas += 1;
      } else if (ch === ';') {
        semicolons += 1;
      }
    }
  }

  return semicolons > commas ? ';' : ',';
};

export const parseCsvGrid = (rawText: string): string[][] => {
  const text = rawText.replace(/^\uFEFF/u, '');
  const delimiter = detectCsvDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] ?? '';

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }

      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
};

const EXCEL_EPOCH_MS = Date.UTC(1899, 11, 30);
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Parses a spreadsheet transaction date (`"03 / 12 / 2025"`, `"03/12/2025"`,
 * `"2025-12-03"`, or an Excel serial day number) into `YYYY-MM-DD`.
 */
export const parseGiftCardDate = (raw: string): string | undefined => {
  const trimmed = raw.trim();

  if (trimmed === '') {
    return undefined;
  }

  if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) {
    return isCalendarDate(trimmed) ? trimmed : undefined;
  }

  const dmy = /^(?<day>\d{1,2})\s*[/.-]\s*(?<month>\d{1,2})\s*[/.-]\s*(?<year>\d{4})$/u.exec(
    trimmed
  )?.groups;

  if (dmy !== undefined) {
    const iso = `${dmy['year']}-${(dmy['month'] ?? '').padStart(2, '0')}-${(dmy['day'] ?? '').padStart(2, '0')}`;

    return isCalendarDate(iso) ? iso : undefined;
  }

  if (/^\d+(?:\.\d+)?$/u.test(trimmed)) {
    const serial = Number(trimmed);

    if (serial >= 25_000 && serial <= 80_000) {
      const iso = DateTime.formatIsoDateUtc(
        DateTime.makeUnsafe(EXCEL_EPOCH_MS + Math.floor(serial) * MS_PER_DAY)
      );

      return isCalendarDate(iso) ? iso : undefined;
    }
  }

  return undefined;
};

const parseBooleanFlag = (raw: string): boolean => {
  const normalized = normalizeKey(raw);

  return (
    normalized === 'oui' || normalized === 'yes' || normalized === 'true' || normalized === '1'
  );
};

/**
 * Classifies a gift card row as `'refunded'`, `'invalid'`, `'test'`, or `'valid'`.
 */
export const classifyGiftCardRow = (input: {
  readonly amountCents: number | null;
  readonly customerName: string;
  readonly notes: string | null;
}): GiftCardStatus => {
  const normalizedNotes = normalizeKey(input.notes ?? '');
  const normalizedName = normalizeKey(input.customerName);

  if (
    (input.amountCents !== null && input.amountCents < 0) ||
    normalizedNotes.includes('remboursement')
  ) {
    return 'refunded';
  }

  if (normalizedNotes.includes('non valide')) {
    return 'invalid';
  }

  if (
    (input.amountCents !== null && input.amountCents <= 100) ||
    /\btest\b/u.test(normalizedName) ||
    normalizedName.includes('sans valeur')
  ) {
    return 'test';
  }

  return 'valid';
};

interface ColumnMap {
  readonly amount: number;
  readonly coffretType: number;
  readonly firstName: number;
  readonly giftId: number;
  readonly lastName: number;
  readonly notes: number;
  readonly paperCardDone: number;
  readonly transactionDate: number;
  readonly used: number;
}

const mapHeaderColumns = (headerRow: readonly string[]): ColumnMap => {
  const indexByKey = new Map<string, number>();

  for (const [index, cell] of headerRow.entries()) {
    const key = normalizeKey(cell);

    if (key !== '' && !indexByKey.has(key)) {
      indexByKey.set(key, index);
    }
  }

  const find = (candidates: readonly string[], fallback: number): number => {
    for (const candidate of candidates) {
      const exact = indexByKey.get(candidate);

      if (exact !== undefined) {
        return exact;
      }
    }

    return fallback;
  };

  return {
    amount: find(['montant', 'amount'], 4),
    coffretType: find(['type de coffret', 'coffret', 'coffret_type', 'coffrettype'], 3),
    firstName: find(['prenom', 'firstname', 'first_name'], 2),
    giftId: find(['id', 'giftid', 'gift_id', 'numero'], 0),
    lastName: find(['nom', 'lastname', 'last_name'], 1),
    notes: find(['colonne 1', 'notes', 'note', 'remarque', 'commentaire'], 9),
    paperCardDone: find(['carton papier realise', 'paper_card_done', 'papercarddone'], 8),
    transactionDate: find(['date de transaction', 'date transaction', 'paymentdate', 'date'], 5),
    used: find(['utilise', 'used'], 7),
  };
};

const sequenceFromGiftId = (giftId: string): number | undefined => {
  const match = /-(?<seq>\d+)$/u.exec(giftId);

  if (match?.groups?.['seq'] === undefined) {
    return undefined;
  }

  const value = Number(match.groups['seq']);

  return Number.isInteger(value) && value >= 1 && value <= 32_767 ? value : undefined;
};

const cellAt = (row: readonly string[], index: number): string => (row[index] ?? '').trim();

const buildImportFromGrid = (grid: readonly (readonly string[])[]): ParsedGiftCardImport => {
  if (grid.length === 0) {
    return { rows: [], skippedBlank: 0, warnings: ['Empty spreadsheet'] };
  }

  const columns = mapHeaderColumns(grid[0] ?? []);
  const rows: ParsedGiftCardRow[] = [];
  const warnings: string[] = [];
  const dayCounters = new Map<string, number>();
  let skippedBlank = 0;

  for (let rowIndex = 1; rowIndex < grid.length; rowIndex += 1) {
    const rawRow = grid[rowIndex] ?? [];
    const hasAnyValue = rawRow.some((cell) => cell.trim() !== '');

    if (!hasAnyValue) {
      skippedBlank += 1;
      continue;
    }

    const giftId = cellAt(rawRow, columns.giftId);
    const lastName = cellAt(rawRow, columns.lastName);
    const firstName = cellAt(rawRow, columns.firstName);
    const rawCoffret = cellAt(rawRow, columns.coffretType);
    const rawAmount = rawRow[columns.amount] ?? '';
    const rawDate = cellAt(rawRow, columns.transactionDate);
    const rawUsed = cellAt(rawRow, columns.used);
    const rawPaper = cellAt(rawRow, columns.paperCardDone);
    const rawNotes = cellAt(rawRow, columns.notes);

    if (giftId === '') {
      warnings.push(`Row ${rowIndex + 1}: skipped (missing giftId)`);
      continue;
    }

    const transactionDate = parseGiftCardDate(rawDate);

    if (transactionDate === undefined) {
      warnings.push(`Row ${rowIndex + 1} (${giftId}): skipped (invalid transaction date)`);
      continue;
    }

    const amountCents = rawAmount.trim() === '' ? null : (parseAmountToCents(rawAmount) ?? null);

    if (rawAmount.trim() !== '' && amountCents === null) {
      warnings.push(`Row ${rowIndex + 1} (${giftId}): unparseable amount, stored as null`);
    }

    const customerName = `${firstName} ${lastName}`.trim().slice(0, 255) || 'Inconnu';
    const coffretType = rawCoffret === '' ? null : normalizeCoffretType(rawCoffret);
    const notes = rawNotes === '' ? null : rawNotes;
    const status = classifyGiftCardRow({ amountCents, customerName, notes });

    const nextCount = (dayCounters.get(transactionDate) ?? 0) + 1;
    const extractedSeq = sequenceFromGiftId(giftId);
    const dailySequence = extractedSeq ?? nextCount;

    dayCounters.set(transactionDate, Math.max(nextCount, dailySequence));

    // Noon UTC maps to 13:00 CET / 14:00 CEST in Europe/Paris, preserving the
    // exact calendar day across both UTC and Europe/Paris regardless of DST.
    const paymentDate = DateTime.toDate(DateTime.makeUnsafe(`${transactionDate}T12:00:00.000Z`));

    rows.push({
      amountCents,
      coffretType,
      customerName,
      dailySequence,
      giftId,
      notes,
      paperCardDone: parseBooleanFlag(rawPaper),
      paymentDate,
      status,
      transactionDate,
      used: parseBooleanFlag(rawUsed),
    });
  }

  return { rows, skippedBlank, warnings };
};

const isZipPayload = (data: Uint8Array): boolean =>
  data.byteLength >= 4 &&
  data[0] === 0x50 &&
  data[1] === 0x4b &&
  data[2] === 0x03 &&
  data[3] === 0x04;

/** Parses an `.xlsx` or `.csv` gift-card inventory export. */
export const parseGiftCardFile = (filePath: string, data: Uint8Array): ParsedGiftCardImport => {
  const lower = filePath.toLowerCase();

  const grid =
    lower.endsWith('.xlsx') || isZipPayload(data)
      ? parseXlsxGrid(data)
      : parseCsvGrid(textDecoder.decode(data));

  return buildImportFromGrid(grid);
};
