import * as DateTime from 'effect/DateTime';

import { parseIsoDay } from '../domain/models.ts';
import type {
  GiftCardChartMode,
  GiftCardDailyPoint,
  GiftCardPresetId,
} from '../domain/models.ts';

export type ChartMode = GiftCardChartMode;

export type PeriodPresetId = GiftCardPresetId;

export type DeltaTone = 'positive' | 'negative' | 'neutral';

export interface PeriodPreset {
  readonly id: PeriodPresetId;
  readonly label: string;
}

export interface DateRange {
  readonly from: string;
  readonly to: string;
}

export interface NiceScale {
  readonly max: number;
  readonly ticks: readonly number[];
}

export interface PeakPoint {
  readonly index: number;
  readonly label: string;
  readonly value: number;
}

export interface IsoDateParts {
  readonly day: number;
  readonly month: number;
  readonly year: number;
}

export interface ModePairValue {
  readonly compare: number;
  readonly current: number;
}

export interface SeparatedLabelPairY {
  readonly primary: number;
  readonly secondary: number;
}

export const MAX_ANALYTICS_RANGE_DAYS = 366;

export const MIN_ANALYTICS_YEAR = 2000;

export const MAX_ANALYTICS_YEAR = 2100;

export const MIN_COMPARE_YEAR = 2025;

export const PERIOD_PRESETS: readonly PeriodPreset[] = [
  { id: 'mtd', label: 'Mois en cours' },
  { id: 'last30', label: '30 jours' },
  { id: 'ytd', label: 'Année' },
];

const MS_PER_DAY = 86_400_000;

const PARIS_ISO_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'Europe/Paris',
  year: 'numeric',
});

const FR_INT_FORMATTER = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 0,
});

const FR_DEC_1_FORMATTER = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
});

const FR_DEC_2_FORMATTER = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 2,
});

const FR_SHORT_DAY_FORMATTER = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const FR_SHORT_DAY_YEAR_FORMATTER = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
  year: 'numeric',
});

const FR_FULL_DATE_FORMATTER = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
  year: 'numeric',
});

const pad2 = (value: number): string => String(value).padStart(2, '0');

/** Today's calendar date (`YYYY-MM-DD`) in Europe/Paris regardless of host TZ. */
export const parisTodayIso = (now: Date): string => {
  const parts = PARIS_ISO_FORMATTER.formatToParts(now);
  let year = '1970';
  let month = '01';
  let day = '01';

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

export const parseIsoDateParts = (iso: string): IsoDateParts => {
  const [year = 1970, month = 1, day = 1] = iso.split('-').map(Number);

  return { day, month, year };
};

export const formatIsoDateParts = (
  year: number,
  month: number,
  day: number
): string => `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;

export const yearOfIso = (iso: string): number => parseIsoDateParts(iso).year;

/** Shift a `YYYY-MM-DD` calendar day by `deltaDays` using pure UTC date math. */
export const shiftIsoDays = (iso: string, deltaDays: number): string => {
  const { day, month, year } = parseIsoDateParts(iso);
  const shifted = DateTime.toDate(
    DateTime.makeUnsafe(Date.UTC(year, month - 1, day + deltaDays))
  );

  return formatIsoDateParts(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate()
  );
};

/** Inclusive calendar days between two `YYYY-MM-DD` dates. */
export const countIsoDays = (from: string, to: string): number => {
  const start = parseIsoDateParts(from);
  const end = parseIsoDateParts(to);
  const startMs = Date.UTC(start.year, start.month - 1, start.day);
  const endMs = Date.UTC(end.year, end.month - 1, end.day);

  return Math.round((endMs - startMs) / MS_PER_DAY) + 1;
};

export const isValidAnalyticsRange = (from: string, to: string): boolean => {
  const start = parseIsoDay(from);
  const end = parseIsoDay(to);

  if (
    start === undefined ||
    end === undefined ||
    !/^\d{4}-\d{2}-\d{2}$/u.test(from) ||
    !/^\d{4}-\d{2}-\d{2}$/u.test(to)
  ) {
    return false;
  }

  if (
    start.year < MIN_ANALYTICS_YEAR ||
    start.year > MAX_ANALYTICS_YEAR ||
    end.year < MIN_ANALYTICS_YEAR ||
    end.year > MAX_ANALYTICS_YEAR
  ) {
    return false;
  }

  if (from > to) {
    return false;
  }

  return countIsoDays(from, to) <= MAX_ANALYTICS_RANGE_DAYS;
};

export const defaultCompareYear = (fromIso: string): number =>
  Math.max(
    MIN_ANALYTICS_YEAR,
    Math.min(MAX_ANALYTICS_YEAR, yearOfIso(fromIso) - 1)
  );

/**
 * Continuous descending list of comparison years starting from `MIN_COMPARE_YEAR`
 * (or earlier when `selectedCompareYear` / `availableYears` reach further back)
 * up through the latest relevant year (`currentParisYear`, `fromYear`,
 * `selectedCompareYear`, or `availableYears`).
 */
export const buildAvailableCompareYears = (
  fromIso: string,
  availableYears: readonly number[],
  selectedCompareYear: number,
  currentParisYear: number
): number[] => {
  const fromYear = yearOfIso(fromIso);
  let minYear = Math.min(MIN_COMPARE_YEAR, selectedCompareYear);
  let maxYear = Math.max(currentParisYear, fromYear, selectedCompareYear);

  for (const year of availableYears) {
    if (year < minYear) {
      minYear = year;
    }

    if (year > maxYear) {
      maxYear = year;
    }
  }

  const years: number[] = [];

  for (let year = maxYear; year >= minYear; year -= 1) {
    years.push(year);
  }

  return years;
};

const PRESET_RESOLVERS: Readonly<
  Record<PeriodPresetId, (todayIso: string) => DateRange>
> = {
  last30: (todayIso) => ({
    from: shiftIsoDays(todayIso, -29),
    to: todayIso,
  }),
  mtd: (todayIso) => {
    const { month, year } = parseIsoDateParts(todayIso);

    return {
      from: formatIsoDateParts(year, month, 1),
      to: todayIso,
    };
  },
  ytd: (todayIso) => {
    const { year } = parseIsoDateParts(todayIso);

    return {
      from: formatIsoDateParts(year, 1, 1),
      to: todayIso,
    };
  },
};

/** Compute a preset's `[from, to]` range anchored to Europe/Paris `todayIso`. */
export const resolvePeriodPreset = (
  presetId: PeriodPresetId,
  todayIso: string
): DateRange => PRESET_RESOLVERS[presetId](todayIso);

export const detectActivePreset = (
  range: DateRange,
  todayIso: string
): PeriodPresetId | null => {
  for (const preset of PERIOD_PRESETS) {
    const resolved = resolvePeriodPreset(preset.id, todayIso);

    if (resolved.from === range.from && resolved.to === range.to) {
      return preset.id;
    }
  }

  return null;
};

const isoToUtcDate = (iso: string): Date => {
  const { day, month, year } = parseIsoDateParts(iso);

  return DateTime.toDate(DateTime.makeUnsafe(Date.UTC(year, month - 1, day)));
};

export const formatFrenchDayShort = (iso: string): string =>
  FR_SHORT_DAY_FORMATTER.format(isoToUtcDate(iso));

export const formatFrenchDateFull = (iso: string): string =>
  FR_FULL_DATE_FORMATTER.format(isoToUtcDate(iso));

export const formatSeriesYearLabel = (from: string, to: string): string => {
  const startYear = yearOfIso(from);
  const endYear = yearOfIso(to);

  if (startYear === endYear) {
    return String(startYear);
  }

  return `${startYear}–${String(endYear).slice(-2)}`;
};

export const formatPeriodRangeLabel = (from: string, to: string): string => {
  if (from === to) {
    return FR_SHORT_DAY_YEAR_FORMATTER.format(isoToUtcDate(from));
  }

  const start = parseIsoDateParts(from);
  const end = parseIsoDateParts(to);

  if (start.year === end.year && start.month === end.month) {
    return `${start.day} – ${FR_SHORT_DAY_YEAR_FORMATTER.format(isoToUtcDate(to))}`;
  }

  if (start.year === end.year) {
    return `${FR_SHORT_DAY_FORMATTER.format(isoToUtcDate(from))} – ${FR_SHORT_DAY_YEAR_FORMATTER.format(isoToUtcDate(to))}`;
  }

  return `${FR_SHORT_DAY_YEAR_FORMATTER.format(isoToUtcDate(from))} – ${FR_SHORT_DAY_YEAR_FORMATTER.format(isoToUtcDate(to))}`;
};

export const formatInt = (value: number): string =>
  FR_INT_FORMATTER.format(Math.round(value));

export const formatSignedInt = (delta: number): string => {
  const rounded = Math.round(delta);

  if (rounded > 0) {
    return `+${FR_INT_FORMATTER.format(rounded)}`;
  }

  return FR_INT_FORMATTER.format(rounded);
};

export const formatCardCount = (count: number): string =>
  `${formatInt(count)} ${Math.abs(count) > 1 ? 'bons' : 'bon'}`;

export const formatSignedCardDelta = (delta: number): string =>
  `${formatSignedInt(delta)} ${Math.abs(delta) > 1 ? 'bons' : 'bon'}`;

export const formatEur = (
  cents: number,
  options?: { readonly decimals?: boolean }
): string => {
  const euros = cents / 100;

  const showDecimals = options?.decimals ?? Math.round(cents) % 100 !== 0;

  const formatted = showDecimals
    ? FR_DEC_2_FORMATTER.format(euros)
    : FR_INT_FORMATTER.format(Math.round(euros));

  return `${formatted} €`;
};

export const formatSignedEur = (
  deltaCents: number,
  options?: { readonly decimals?: boolean }
): string => {
  if (deltaCents > 0) {
    return `+${formatEur(deltaCents, options)}`;
  }

  return formatEur(deltaCents, options);
};

export const formatCompactEurAxis = (euros: number): string => {
  if (euros === 0) {
    return '0 €';
  }

  if (Math.abs(euros) >= 1000) {
    const thousands = euros / 1000;
    const isWhole = Math.abs(thousands - Math.round(thousands)) < 0.001;

    const label = isWhole
      ? FR_INT_FORMATTER.format(Math.round(thousands))
      : FR_DEC_1_FORMATTER.format(thousands);

    return `${label} k€`;
  }

  return `${FR_INT_FORMATTER.format(Math.round(euros))} €`;
};

export const formatSignedPercent = (pct: number | null): string => {
  if (pct === null) {
    return '—';
  }

  const normalized = Object.is(pct, -0) ? 0 : pct;
  const prefix = normalized > 0 ? '+' : '';

  return `${prefix}${FR_DEC_1_FORMATTER.format(normalized)} %`;
};

export const getDeltaTone = (pct: number | null): DeltaTone => {
  if (pct === null) {
    return 'neutral';
  }

  return pct >= 0 ? 'positive' : 'negative';
};

/**
 * Generates clean, human-friendly Y-axis ticks (1 / 2 / 2.5 / 5 × 10^k steps)
 * covering `[0, max]` where `max >= rawMax`.
 */
export const computeNiceScale = (
  rawMax: number,
  targetIntervals = 4,
  options?: { readonly integerOnly?: boolean }
): NiceScale => {
  const intervals = Math.max(1, Math.round(targetIntervals));

  if (!Number.isFinite(rawMax) || rawMax <= 0) {
    const step = 1;
    const ticks: number[] = [];

    for (let index = 0; index <= intervals; index += 1) {
      ticks.push(index * step);
    }

    return { max: intervals * step, ticks };
  }

  const roughStep = rawMax / intervals;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;

  let niceFactor = 10;

  if (normalized <= 1) {
    niceFactor = 1;
  } else if (normalized <= 2) {
    niceFactor = 2;
  } else if (normalized <= 2.5) {
    niceFactor = 2.5;
  } else if (normalized <= 5) {
    niceFactor = 5;
  }

  let step = niceFactor * magnitude;

  if (options?.integerOnly === true && step < 1) {
    step = 1;
  } else if (options?.integerOnly === true && !Number.isInteger(step)) {
    step = Math.ceil(step);
  }

  const stepCount = Math.max(1, Math.ceil(rawMax / step));
  const max = Number((stepCount * step).toFixed(6));
  const ticks: number[] = [];

  for (let index = 0; index <= stepCount; index += 1) {
    ticks.push(Number((index * step).toFixed(6)));
  }

  return { max, ticks };
};

/**
 * Picks which X-axis indices display labels so ranges > 20 days never overlap.
 * Always keeps the first and last day while avoiding last-two collisions.
 */
export const computeAxisTickIndices = (
  totalPoints: number,
  maxLabels = 12
): Set<number> => {
  const indices = new Set<number>();

  if (totalPoints <= 0) {
    return indices;
  }

  if (totalPoints <= 20) {
    for (let index = 0; index < totalPoints; index += 1) {
      indices.add(index);
    }

    return indices;
  }

  const lastIndex = totalPoints - 1;
  const step = Math.max(2, Math.ceil(totalPoints / Math.max(2, maxLabels)));

  for (let index = 0; index < lastIndex; index += step) {
    if (lastIndex - index >= Math.ceil(step * 0.6)) {
      indices.add(index);
    }
  }

  indices.add(0);
  indices.add(lastIndex);

  return indices;
};

const MODE_VALUE_EXTRACTORS: Readonly<
  Record<ChartMode, (point: GiftCardDailyPoint) => ModePairValue>
> = {
  count: (point) => ({
    compare: point.compareCount,
    current: point.currentCount,
  }),
  cumulative: (point) => ({
    compare: point.compareCumulativeCents / 100,
    current: point.currentCumulativeCents / 100,
  }),
  volume: (point) => ({
    compare: point.compareVolumeCents / 100,
    current: point.currentVolumeCents / 100,
  }),
};

export const valueForMode = (
  point: GiftCardDailyPoint,
  mode: ChartMode
): ModePairValue => MODE_VALUE_EXTRACTORS[mode](point);

export const findPeakPoint = (
  points: readonly GiftCardDailyPoint[],
  mode: 'volume' | 'count'
): PeakPoint | null => {
  let best: PeakPoint | null = null;

  for (const [index, point] of points.entries()) {
    const value =
      mode === 'volume' ? point.currentVolumeCents / 100 : point.currentCount;

    if (value > 0 && (best === null || value > best.value)) {
      best = { index, label: point.label, value };
    }
  }

  return best;
};

export const computeBarWidthPct = (value: number, maxValue: number): number => {
  if (maxValue <= 0 || value <= 0) {
    return 0;
  }

  return Math.min(100, (value / maxValue) * 100);
};

/**
 * Compact X-axis label for a daily point: day number when the window stays
 * inside a single month (with month on the first day), or short `d MMM` when
 * the window crosses months.
 */
export const formatChartAxisLabel = (
  isoDate: string,
  index: number,
  singleMonth: boolean
): string => {
  if (!singleMonth || index === 0) {
    return formatFrenchDayShort(isoDate);
  }

  return String(parseIsoDateParts(isoDate).day);
};

const clampNumber = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Separates two Y coordinates by at least `minGap` within `[minY, maxY]` so
 * right-edge cumulative callouts never collide when totals are close.
 */
export const separateLabelPairY = (
  primaryY: number,
  secondaryY: number,
  minY: number,
  maxY: number,
  minGap = 15
): SeparatedLabelPairY => {
  let first = clampNumber(primaryY, minY, maxY);
  let second = clampNumber(secondaryY, minY, maxY);

  if (Math.abs(first - second) < minGap) {
    const mid = (first + second) / 2;

    if (first <= second) {
      first = clampNumber(mid - minGap / 2, minY, maxY);
      second = clampNumber(first + minGap, minY, maxY);
    } else {
      second = clampNumber(mid - minGap / 2, minY, maxY);
      first = clampNumber(second + minGap, minY, maxY);
    }
  }

  return { primary: first, secondary: second };
};
