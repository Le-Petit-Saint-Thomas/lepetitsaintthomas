// Pure Year-over-Year analytics for gift card ("bon cadeau") orders:
// Europe/Paris calendar day bucketing, safe comparison-year alignment
// (including Feb 29 leap years), coffret normalization, and KPI deltas.
import { DateTime } from 'effect';

import { isJsonNumber, isJsonString } from '#app/http.ts';
import type { JsonValue } from '#app/http.ts';
import { isCalendarDate } from '#shared/fields.ts';

export const GIFT_CARD_STATUSES = ['valid', 'refunded', 'invalid', 'test'] as const;

export type GiftCardStatus = (typeof GIFT_CARD_STATUSES)[number];

const STATUS_SET: ReadonlySet<string> = new Set(GIFT_CARD_STATUSES);

export const isGiftCardStatus = (value: string): value is GiftCardStatus => STATUS_SET.has(value);

/** Maximum inclusive calendar-day span for a single analytics query. */
export const MAX_ANALYTICS_DAYS = 366;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const PARIS_DAY_FORMATTER = new Intl.DateTimeFormat('en-US', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Europe/Paris',
  year: 'numeric',
});

const FRENCH_SHORT_DAY = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const CANONICAL_COFFRETS = new Map<string, string>([
  ['coffret decouverte', 'Coffret Découverte'],
  ['coffret maraichin', 'Coffret Maraîchin'],
  ['coffret saint thomas', 'Coffret Saint Thomas'],
  ['coffret sur mesure', 'Coffret Sur Mesure'],
]);

/** Lowercases, trims, collapses spaces, and strips diacritics for matching. */
export const normalizeKey = (value: string): string =>
  value
    .normalize('NFD')
    .replaceAll(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replaceAll(/\s+/gu, ' ')
    .trim();

/** Normalizes known coffret variants (missing accents, whitespace); falls back to "Autre". */
export const normalizeCoffretType = (raw: string | null | undefined): string => {
  if (raw === null || raw === undefined) {
    return 'Autre';
  }

  const trimmed = raw.trim().replaceAll(/\s+/gu, ' ');

  if (trimmed === '') {
    return 'Autre';
  }

  return CANONICAL_COFFRETS.get(normalizeKey(trimmed)) ?? trimmed;
};

/**
 * Parses an amount in euros (number or string like `"147.00"`, `"147,00"`,
 * `"\t110.00"`, `"-167.00"`, `"167 €"`) into integer cents.
 */
export const parseAmountToCents = (raw: JsonValue | undefined): number | undefined => {
  if (isJsonNumber(raw)) {
    if (!Number.isFinite(raw) || Math.abs(raw) > 100_000) {
      return undefined;
    }

    return Math.round(raw * 100);
  }

  if (!isJsonString(raw)) {
    return undefined;
  }

  const cleaned = raw
    .replaceAll(/[\s\u00A0\u202F€]/gu, '')
    .replaceAll(',', '.')
    .trim();

  if (cleaned === '' || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/u.test(cleaned)) {
    return undefined;
  }

  const euros = Number(cleaned);

  if (!Number.isFinite(euros) || Math.abs(euros) > 100_000) {
    return undefined;
  }

  return Math.round(euros * 100);
};

/** Formats an instant as a `YYYY-MM-DD` calendar day in `Europe/Paris`. */
export const toParisDay = (date: Date): string => {
  const parts = PARIS_DAY_FORMATTER.formatToParts(date);
  let year = '';
  let month = '';
  let day = '';

  for (const part of parts) {
    if (part.type === 'year') {
      year = part.value;
    } else if (part.type === 'month') {
      month = part.value;
    } else if (part.type === 'day') {
      day = part.value;
    }
  }

  return `${year}-${month}-${day}`;
};

interface IsoParts {
  readonly day: number;
  readonly month: number;
  readonly year: number;
}

const parseIsoParts = (iso: string): IsoParts => {
  const [year = 0, month = 1, day = 1] = iso.split('-').map(Number);

  return { day, month, year };
};

const formatIsoParts = (year: number, month: number, day: number): string =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Shifts a `YYYY-MM-DD` day by `-yearDelta` years, clamping Feb 29 to Feb 28 on non-leap years. */
const shiftEndpoint = (iso: string, yearDelta: number): string => {
  const { day, month, year } = parseIsoParts(iso);
  const targetYear = year - yearDelta;
  const clampedDay = month === 2 && day === 29 && !isLeapYear(targetYear) ? 28 : day;

  return formatIsoParts(targetYear, month, clampedDay);
};

/** Expands `[from, to]` (inclusive `YYYY-MM-DD`) into ordered calendar days. */
export const expandCalendarDays = (from: string, to: string): string[] => {
  const end = Date.parse(`${to}T00:00:00.000Z`);
  const days: string[] = [];

  for (let current = Date.parse(`${from}T00:00:00.000Z`); current <= end; current += MS_PER_DAY) {
    days.push(DateTime.formatIsoDateUtc(DateTime.makeUnsafe(current)));
  }

  return days;
};

const shortFrenchLabel = (iso: string): string => {
  const { day, month, year } = parseIsoParts(iso);

  return FRENCH_SHORT_DAY.format(
    DateTime.toDate(DateTime.makeUnsafe(Date.UTC(year, month - 1, day)))
  );
};

const utcStartOfBufferedDay = (iso: string): Date =>
  DateTime.toDate(DateTime.makeUnsafe(Date.parse(`${iso}T00:00:00.000Z`) - MS_PER_DAY));

const utcEndOfBufferedDay = (iso: string): Date =>
  DateTime.toDate(DateTime.makeUnsafe(Date.parse(`${iso}T23:59:59.999Z`) + MS_PER_DAY));

export interface AnalyticsWindow {
  readonly compareFrom: string;
  readonly compareTo: string;
  readonly compareUtcEnd: Date;
  readonly compareUtcStart: Date;
  readonly currentDays: readonly string[];
  readonly currentUtcEnd: Date;
  readonly currentUtcStart: Date;
  readonly daysCount: number;
  readonly from: string;
  readonly to: string;
  readonly yearDelta: number;
}

/**
 * Resolves the current and comparison windows plus buffered UTC bounds
 * (±1 day) so an indexed `paymentDate` query never misses a Paris-day boundary.
 */
export const resolveAnalyticsWindow = (
  from: string,
  to: string,
  compareYear?: number
): AnalyticsWindow => {
  const fromYear = parseIsoParts(from).year;
  const effectiveCompareYear = compareYear ?? fromYear - 1;
  const yearDelta = fromYear - effectiveCompareYear;
  const compareFrom = shiftEndpoint(from, yearDelta);
  const compareTo = shiftEndpoint(to, yearDelta);
  const currentDays = expandCalendarDays(from, to);

  return {
    compareFrom,
    compareTo,
    compareUtcEnd: utcEndOfBufferedDay(compareTo),
    compareUtcStart: utcStartOfBufferedDay(compareFrom),
    currentDays,
    currentUtcEnd: utcEndOfBufferedDay(to),
    currentUtcStart: utcStartOfBufferedDay(from),
    daysCount: currentDays.length,
    from,
    to,
    yearDelta,
  };
};

export interface GiftCardAnalyticsRecord {
  readonly amountCents: number | null;
  readonly coffretType: string | null;
  readonly paymentDate: Date;
  readonly status: string;
}

export interface GiftCardGlobalMeta {
  readonly availableYears: readonly number[];
  readonly maxDate: string | null;
  readonly minDate: string | null;
  readonly totalValidCards: number;
}

export type GiftCardPeriodTotals = {
  readonly averageCents: number;
  readonly count: number;
  readonly volumeCents: number;
};

export type GiftCardDelta = {
  readonly averageDeltaCents: number;
  readonly averageDeltaPct: number | null;
  readonly countDelta: number;
  readonly countDeltaPct: number | null;
  readonly volumeDeltaCents: number;
  readonly volumeDeltaPct: number | null;
};

export type GiftCardDailyPoint = {
  readonly compareCount: number;
  readonly compareCumulativeCents: number;
  readonly compareDate: string | null;
  readonly compareVolumeCents: number;
  readonly currentCount: number;
  readonly currentCumulativeCents: number;
  readonly currentDate: string;
  readonly currentVolumeCents: number;
  readonly dayIndex: number;
  readonly label: string;
};

export type GiftCardCoffretComparison = {
  readonly coffretType: string;
  readonly compareCount: number;
  readonly compareVolumeCents: number;
  readonly countDelta: number;
  readonly currentCount: number;
  readonly currentVolumeCents: number;
  readonly volumeDeltaCents: number;
  readonly volumeDeltaPct: number | null;
};

export type GiftCardAnalyticsResponse = {
  readonly byCoffret: readonly GiftCardCoffretComparison[];
  readonly comparison: GiftCardPeriodTotals;
  readonly current: GiftCardPeriodTotals;
  readonly daily: readonly GiftCardDailyPoint[];
  readonly delta: GiftCardDelta;
  readonly meta: {
    readonly availableYears: readonly number[];
    readonly excludedInRange: number;
    readonly maxDate: string | null;
    readonly minDate: string | null;
    readonly totalValidCards: number;
    readonly unpricedInRange: number;
  };
  readonly period: {
    readonly compareFrom: string;
    readonly compareTo: string;
    readonly daysCount: number;
    readonly from: string;
    readonly to: string;
  };
};

const percentDelta = (current: number, baseline: number): number | null =>
  baseline === 0 ? null : Math.round(((current - baseline) / baseline) * 1000) / 10;

const totalsOf = (count: number, volumeCents: number): GiftCardPeriodTotals => ({
  averageCents: count > 0 ? Math.round(volumeCents / count) : 0,
  count,
  volumeCents,
});

interface DayBucket {
  count: number;
  volumeCents: number;
}

interface CoffretBucket {
  compareCount: number;
  compareVolumeCents: number;
  currentCount: number;
  currentVolumeCents: number;
}

const isValidPriced = (record: GiftCardAnalyticsRecord): boolean =>
  record.status === 'valid' && record.amountCents !== null && record.amountCents > 0;

/** Derives global metadata directly from an in-memory set of records (useful in tests/CLI). */
export const computeGlobalMetaFromRecords = (
  records: readonly GiftCardAnalyticsRecord[]
): GiftCardGlobalMeta => {
  const years = new Set<number>();
  let minDate: string | null = null;
  let maxDate: string | null = null;
  let totalValidCards = 0;

  for (const record of records) {
    if (!isValidPriced(record)) {
      continue;
    }

    const day = toParisDay(record.paymentDate);

    totalValidCards += 1;
    years.add(parseIsoParts(day).year);

    if (minDate === null || day < minDate) {
      minDate = day;
    }

    if (maxDate === null || day > maxDate) {
      maxDate = day;
    }
  }

  return {
    availableYears: [...years].toSorted((a, b) => a - b),
    maxDate,
    minDate,
    totalValidCards,
  };
};

/**
 * Computes full YoY analytics for `window` from `records` (which must cover
 * at least the current and comparison Paris-day ranges) and `globalMeta`.
 */
export const computeGiftCardAnalytics = (
  records: readonly GiftCardAnalyticsRecord[],
  window: AnalyticsWindow,
  globalMeta?: GiftCardGlobalMeta
): GiftCardAnalyticsResponse => {
  const currentByDay = new Map<string, DayBucket>();
  const compareByDay = new Map<string, DayBucket>();
  const coffrets = new Map<string, CoffretBucket>();

  let currentCount = 0;
  let currentVolumeCents = 0;
  let compareCount = 0;
  let compareVolumeCents = 0;
  let excludedInRange = 0;
  let unpricedInRange = 0;

  const bumpDay = (map: Map<string, DayBucket>, day: string, amountCents: number): void => {
    const existing = map.get(day);

    if (existing === undefined) {
      map.set(day, { count: 1, volumeCents: amountCents });
    } else {
      existing.count += 1;
      existing.volumeCents += amountCents;
    }
  };

  const getCoffret = (name: string): CoffretBucket => {
    let bucket = coffrets.get(name);

    if (bucket === undefined) {
      bucket = {
        compareCount: 0,
        compareVolumeCents: 0,
        currentCount: 0,
        currentVolumeCents: 0,
      };
      coffrets.set(name, bucket);
    }

    return bucket;
  };

  for (const record of records) {
    const day = toParisDay(record.paymentDate);
    const inCurrent = day >= window.from && day <= window.to;
    const inCompare = day >= window.compareFrom && day <= window.compareTo;

    if (!inCurrent && !inCompare) {
      continue;
    }

    if (record.status !== 'valid') {
      excludedInRange += 1;
      continue;
    }

    if (record.amountCents === null || record.amountCents <= 0) {
      unpricedInRange += 1;
      continue;
    }

    const coffretName = normalizeCoffretType(record.coffretType);
    const coffret = getCoffret(coffretName);

    if (inCurrent) {
      currentCount += 1;
      currentVolumeCents += record.amountCents;
      bumpDay(currentByDay, day, record.amountCents);
      coffret.currentCount += 1;
      coffret.currentVolumeCents += record.amountCents;
    }

    if (inCompare) {
      compareCount += 1;
      compareVolumeCents += record.amountCents;
      bumpDay(compareByDay, day, record.amountCents);
      coffret.compareCount += 1;
      coffret.compareVolumeCents += record.amountCents;
    }
  }

  // Pair each current calendar day with its aligned comparison calendar day.
  const alignedCompareDates: (string | null)[] = window.currentDays.map((currentDate) => {
    const { day, month, year } = parseIsoParts(currentDate);
    const targetYear = year - window.yearDelta;
    const candidate = formatIsoParts(targetYear, month, day);

    if (isCalendarDate(candidate)) {
      return candidate;
    }

    // Leap day (Feb 29) against a non-leap comparison year:
    // map to Feb 28 only when this is a single-day Feb 29 query; otherwise leave null.
    return window.currentDays.length === 1 ? formatIsoParts(targetYear, 2, 28) : null;
  });

  // If the comparison year is a leap year and includes a Feb 29 inside
  // [compareFrom, compareTo] that has no direct current-year slot, roll it
  // into the preceding Feb 28 slot so daily totals reconcile with comparison totals.
  const alignedSet = new Set(
    alignedCompareDates.filter((value): value is string => value !== null)
  );

  const rolledIntoCompareDay = new Map<string, DayBucket>();

  for (const [compareDay, bucket] of compareByDay.entries()) {
    if (alignedSet.has(compareDay)) {
      continue;
    }

    const { day, month, year } = parseIsoParts(compareDay);
    const fallback = month === 2 && day === 29 ? formatIsoParts(year, 2, 28) : null;

    const target =
      fallback !== null && alignedSet.has(fallback)
        ? fallback
        : (alignedCompareDates.findLast((value) => value !== null && value < compareDay) ??
          alignedCompareDates.find((value) => value !== null) ??
          null);

    if (target !== null) {
      const existing = rolledIntoCompareDay.get(target);

      if (existing === undefined) {
        rolledIntoCompareDay.set(target, {
          count: bucket.count,
          volumeCents: bucket.volumeCents,
        });
      } else {
        existing.count += bucket.count;
        existing.volumeCents += bucket.volumeCents;
      }
    }
  }

  let currentCumulativeCents = 0;
  let compareCumulativeCents = 0;

  const daily: GiftCardDailyPoint[] = window.currentDays.map((currentDate, dayIndex) => {
    const compareDate = alignedCompareDates[dayIndex] ?? null;
    const curBucket = currentByDay.get(currentDate);
    const cmpBucket = compareDate === null ? undefined : compareByDay.get(compareDate);
    const rolledBucket = compareDate === null ? undefined : rolledIntoCompareDay.get(compareDate);

    const dayCurrentCount = curBucket?.count ?? 0;
    const dayCurrentVolumeCents = curBucket?.volumeCents ?? 0;
    const dayCompareCount = (cmpBucket?.count ?? 0) + (rolledBucket?.count ?? 0);
    const dayCompareVolumeCents = (cmpBucket?.volumeCents ?? 0) + (rolledBucket?.volumeCents ?? 0);

    currentCumulativeCents += dayCurrentVolumeCents;
    compareCumulativeCents += dayCompareVolumeCents;

    return {
      compareCount: dayCompareCount,
      compareCumulativeCents,
      compareDate,
      compareVolumeCents: dayCompareVolumeCents,
      currentCount: dayCurrentCount,
      currentCumulativeCents,
      currentDate,
      currentVolumeCents: dayCurrentVolumeCents,
      dayIndex,
      label: shortFrenchLabel(currentDate),
    };
  });

  const current = totalsOf(currentCount, currentVolumeCents);
  const comparison = totalsOf(compareCount, compareVolumeCents);

  const delta: GiftCardDelta = {
    averageDeltaCents: current.averageCents - comparison.averageCents,
    averageDeltaPct: percentDelta(current.averageCents, comparison.averageCents),
    countDelta: current.count - comparison.count,
    countDeltaPct: percentDelta(current.count, comparison.count),
    volumeDeltaCents: current.volumeCents - comparison.volumeCents,
    volumeDeltaPct: percentDelta(current.volumeCents, comparison.volumeCents),
  };

  const byCoffret: GiftCardCoffretComparison[] = [...coffrets.entries()]
    .map(([coffretType, bucket]) => ({
      coffretType,
      compareCount: bucket.compareCount,
      compareVolumeCents: bucket.compareVolumeCents,
      countDelta: bucket.currentCount - bucket.compareCount,
      currentCount: bucket.currentCount,
      currentVolumeCents: bucket.currentVolumeCents,
      volumeDeltaCents: bucket.currentVolumeCents - bucket.compareVolumeCents,
      volumeDeltaPct: percentDelta(bucket.currentVolumeCents, bucket.compareVolumeCents),
    }))
    .toSorted(
      (a, b) =>
        b.currentVolumeCents - a.currentVolumeCents ||
        b.compareVolumeCents - a.compareVolumeCents ||
        a.coffretType.localeCompare(b.coffretType, 'fr')
    );

  const resolvedMeta = globalMeta ?? computeGlobalMetaFromRecords(records);

  return {
    byCoffret,
    comparison,
    current,
    daily,
    delta,
    meta: {
      availableYears: resolvedMeta.availableYears,
      excludedInRange,
      maxDate: resolvedMeta.maxDate,
      minDate: resolvedMeta.minDate,
      totalValidCards: resolvedMeta.totalValidCards,
      unpricedInRange,
    },
    period: {
      compareFrom: window.compareFrom,
      compareTo: window.compareTo,
      daysCount: window.daysCount,
      from: window.from,
      to: window.to,
    },
  };
};
