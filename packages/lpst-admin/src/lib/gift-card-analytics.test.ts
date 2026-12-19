import type { GiftCardDailyPoint } from 'lpst-api-hooks/types';
import { resolveDateRangeClick } from 'lpst-ui/components/date-range-field';
import { describe, expect, test } from 'vitest';

import {
  buildAvailableCompareYears,
  computeAxisTickIndices,
  computeBarWidthPct,
  computeNiceScale,
  countIsoDays,
  defaultCompareYear,
  detectActivePreset,
  findPeakPoint,
  formatCardCount,
  formatChartAxisLabel,
  formatCompactEurAxis,
  formatEur,
  formatFrenchDateFull,
  formatFrenchDayShort,
  formatInt,
  formatPeriodRangeLabel,
  formatSeriesYearLabel,
  formatSignedCardDelta,
  formatSignedEur,
  formatSignedInt,
  formatSignedPercent,
  getDeltaTone,
  isValidAnalyticsRange,
  localDateToIso,
  parisTodayIso,
  PERIOD_PRESETS,
  resolvePeriodPreset,
  separateLabelPairY,
  shiftIsoDays,
  valueForMode,
} from './gift-card-analytics';

const normalizeSpaces = (text: string): string =>
  text.replaceAll(/[\u00A0\u202F]/gu, ' ');

describe('Europe/Paris date & preset helpers', () => {
  test('parisTodayIso respects Europe/Paris timezone across midnight boundaries', () => {
    // 23:30 UTC on Dec 18 is already Dec 19 in Paris (CET = UTC+1)
    expect(parisTodayIso(new Date('2026-12-18T23:30:00.000Z'))).toBe(
      '2026-12-19'
    );
    // 22:30 UTC on Dec 18 is still Dec 18 in Paris
    expect(parisTodayIso(new Date('2026-12-18T22:30:00.000Z'))).toBe(
      '2026-12-18'
    );
  });

  test('shiftIsoDays handles month and leap-year rollovers cleanly', () => {
    expect(shiftIsoDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftIsoDays('2025-03-01', -1)).toBe('2025-02-28');
    expect(shiftIsoDays('2026-01-05', -10)).toBe('2025-12-26');
  });

  test('resolvePeriodPreset computes all 3 quick presets correctly', () => {
    expect(PERIOD_PRESETS.map((preset) => preset.label)).toEqual([
      'Mois en cours',
      '30 jours',
      'Année',
    ]);
    expect(resolvePeriodPreset('mtd', '2026-12-19')).toEqual({
      from: '2026-12-01',
      to: '2026-12-19',
    });
    expect(resolvePeriodPreset('last30', '2026-12-19')).toEqual({
      from: '2026-11-20',
      to: '2026-12-19',
    });
    expect(countIsoDays('2026-11-20', '2026-12-19')).toBe(30);
    expect(resolvePeriodPreset('ytd', '2026-12-19')).toEqual({
      from: '2026-01-01',
      to: '2026-12-19',
    });
  });

  test('detectActivePreset matches exact presets and returns null for custom ranges', () => {
    expect(
      detectActivePreset({ from: '2026-12-01', to: '2026-12-19' }, '2026-12-19')
    ).toBe('mtd');
    expect(
      detectActivePreset({ from: '2026-11-20', to: '2026-12-19' }, '2026-12-19')
    ).toBe('last30');
    expect(
      detectActivePreset({ from: '2026-01-01', to: '2026-12-19' }, '2026-12-19')
    ).toBe('ytd');
    expect(
      detectActivePreset({ from: '2026-12-03', to: '2026-12-18' }, '2026-12-19')
    ).toBeNull();
  });

  test('resolveDateRangeClick supports forward, backward, 1-day, and max-days guard', () => {
    const dec3 = new Date(2026, 11, 3);
    const dec18 = new Date(2026, 11, 18);
    const nextYearDec10 = new Date(2027, 11, 10);

    expect(resolveDateRangeClick(null, dec3, 366)).toEqual({
      kind: 'draft',
      start: dec3,
    });

    const forward = resolveDateRangeClick(dec3, dec18, 366);

    expect(forward.kind).toBe('commit');

    if (forward.kind !== 'commit') {
      throw new Error('Expected forward commit');
    }

    expect(localDateToIso(forward.range.from)).toBe('2026-12-03');
    expect(localDateToIso(forward.range.to)).toBe('2026-12-18');

    const backward = resolveDateRangeClick(dec18, dec3, 366);

    if (backward.kind !== 'commit') {
      throw new Error('Expected backward commit');
    }

    expect(localDateToIso(backward.range.from)).toBe('2026-12-03');
    expect(localDateToIso(backward.range.to)).toBe('2026-12-18');

    const singleDay = resolveDateRangeClick(dec3, dec3, 366);

    if (singleDay.kind !== 'commit') {
      throw new Error('Expected single-day commit');
    }

    expect(localDateToIso(singleDay.range.from)).toBe('2026-12-03');
    expect(localDateToIso(singleDay.range.to)).toBe('2026-12-03');

    expect(resolveDateRangeClick(dec3, nextYearDec10, 366)).toEqual({
      kind: 'exceeded',
      maxDays: 366,
    });
  });

  test('range validation enforces ordering and 366-day max', () => {
    expect(isValidAnalyticsRange('2026-12-18', '2026-12-18')).toBe(true);
    expect(isValidAnalyticsRange('2026-12-19', '2026-12-18')).toBe(false);
    expect(isValidAnalyticsRange('2024-01-01', '2024-12-31')).toBe(true);
    expect(isValidAnalyticsRange('2024-01-01', '2025-01-01')).toBe(false);
  });

  test('compareYear defaults and generates a continuous descending year list from 2025 through upcoming years', () => {
    expect(defaultCompareYear('2026-12-03')).toBe(2025);
    expect(buildAvailableCompareYears('2026-12-03', [], 2025, 2026)).toEqual([
      2026, 2025,
    ]);
    expect(
      buildAvailableCompareYears('2027-12-03', [2025, 2026], 2026, 2027)
    ).toEqual([2027, 2026, 2025]);
    expect(
      buildAvailableCompareYears('2028-06-15', [2025, 2026], 2027, 2028)
    ).toEqual([2028, 2027, 2026, 2025]);
    expect(
      buildAvailableCompareYears('2025-12-03', [2025, 2026], 2024, 2026)
    ).toEqual([2026, 2025, 2024]);
    expect(
      buildAvailableCompareYears('2026-12-03', [2023, 2025, 2026], 2025, 2026)
    ).toEqual([2026, 2025, 2024, 2023]);
  });
});

describe('French formatters and delta tones', () => {
  test('formats euros, signed deltas, integers and cards in French', () => {
    expect(normalizeSpaces(formatEur(809_900))).toBe('8 099 €');
    expect(normalizeSpaces(formatEur(13_498, { decimals: true }))).toBe(
      '134,98 €'
    );
    expect(normalizeSpaces(formatEur(12_350))).toBe('123,50 €');
    expect(normalizeSpaces(formatEur(0))).toBe('0 €');

    expect(normalizeSpaces(formatSignedEur(290_500))).toBe('+2 905 €');
    expect(normalizeSpaces(formatSignedEur(-15_000))).toBe('-150 €');
    expect(normalizeSpaces(formatSignedEur(0))).toBe('0 €');
    expect(normalizeSpaces(formatSignedEur(180, { decimals: true }))).toBe(
      '+1,80 €'
    );

    expect(normalizeSpaces(formatInt(1250))).toBe('1 250');
    expect(normalizeSpaces(formatSignedInt(21))).toBe('+21');
    expect(normalizeSpaces(formatSignedInt(-5))).toBe('-5');
    expect(normalizeSpaces(formatSignedInt(0))).toBe('0');

    expect(formatCardCount(0)).toBe('0 bon');
    expect(formatCardCount(1)).toBe('1 bon');
    expect(formatCardCount(15)).toBe('15 bons');
    expect(formatSignedCardDelta(1)).toBe('+1 bon');
    expect(formatSignedCardDelta(-3)).toBe('-3 bons');
  });

  test('formats compact euro Y-axis labels cleanly', () => {
    expect(normalizeSpaces(formatCompactEurAxis(0))).toBe('0 €');
    expect(normalizeSpaces(formatCompactEurAxis(350))).toBe('350 €');
    expect(normalizeSpaces(formatCompactEurAxis(2000))).toBe('2 k€');
    expect(normalizeSpaces(formatCompactEurAxis(1500))).toBe('1,5 k€');
  });

  test('formats signed percentages and delta tones including zero baseline', () => {
    expect(normalizeSpaces(formatSignedPercent(53.84))).toBe('+53,8 %');
    expect(normalizeSpaces(formatSignedPercent(-12.34))).toBe('-12,3 %');
    expect(normalizeSpaces(formatSignedPercent(0))).toBe('0,0 %');
    expect(normalizeSpaces(formatSignedPercent(-0))).toBe('0,0 %');
    expect(formatSignedPercent(null)).toBe('—');

    expect(getDeltaTone(null)).toBe('neutral');
    expect(getDeltaTone(0)).toBe('positive');
    expect(getDeltaTone(15.2)).toBe('positive');
    expect(getDeltaTone(-0.1)).toBe('negative');
  });

  test('formats French period range and series year labels', () => {
    expect(formatSeriesYearLabel('2026-12-03', '2026-12-18')).toBe('2026');
    expect(formatSeriesYearLabel('2025-12-20', '2026-01-05')).toBe('2025–26');

    expect(formatPeriodRangeLabel('2026-12-03', '2026-12-18')).toContain(
      '3 – 18'
    );
    expect(formatPeriodRangeLabel('2026-12-18', '2026-12-18')).toContain('18');
    expect(formatFrenchDayShort('2026-12-03')).toContain('3');
    expect(formatFrenchDateFull('2026-12-03')).toContain('décembre 2026');
  });
});

describe('SVG scaling, axis thinning and peak helpers', () => {
  test('computeNiceScale handles zero, small integers and large euro volumes', () => {
    const zero = computeNiceScale(0, 4);

    expect(zero.max).toBe(4);
    expect(zero.ticks).toEqual([0, 1, 2, 3, 4]);

    const smallCount = computeNiceScale(9, 4, { integerOnly: true });

    expect(smallCount.max).toBeGreaterThanOrEqual(9);
    expect(smallCount.ticks.every((tick) => Number.isInteger(tick))).toBe(true);
    expect(smallCount.ticks[0]).toBe(0);
    expect(smallCount.ticks.at(-1)).toBe(smallCount.max);

    const cumulative = computeNiceScale(8099, 4);

    expect(cumulative.max).toBeGreaterThanOrEqual(8099);
    expect(cumulative.ticks[0]).toBe(0);
    expect(cumulative.ticks.at(-1)).toBe(cumulative.max);
    expect(cumulative.ticks.length).toBeGreaterThanOrEqual(4);
  });

  test('computeAxisTickIndices preserves <=20 days and thins longer ranges', () => {
    expect([...computeAxisTickIndices(0)]).toEqual([]);
    expect([...computeAxisTickIndices(1)]).toEqual([0]);
    expect(computeAxisTickIndices(16).size).toBe(16);
    expect(computeAxisTickIndices(20).size).toBe(20);

    const thinned = computeAxisTickIndices(90, 10);

    expect(thinned.has(0)).toBe(true);
    expect(thinned.has(89)).toBe(true);
    expect(thinned.size).toBeLessThanOrEqual(12);
    expect(thinned.has(88)).toBe(false);
  });

  test('findPeakPoint and valueForMode handle leap-year null compareDate and single day', () => {
    const leapDay: GiftCardDailyPoint = {
      compareCount: 0,
      compareCumulativeCents: 0,
      compareDate: null,
      compareVolumeCents: 0,
      currentCount: 2,
      currentCumulativeCents: 29_400,
      currentDate: '2024-02-29',
      currentVolumeCents: 29_400,
      dayIndex: 0,
      label: '29 févr.',
    };

    const nextDay: GiftCardDailyPoint = {
      compareCount: 4,
      compareCumulativeCents: 53_100,
      compareDate: '2023-03-01',
      compareVolumeCents: 53_100,
      currentCount: 9,
      currentCumulativeCents: 159_700,
      currentDate: '2024-03-01',
      currentVolumeCents: 130_300,
      dayIndex: 1,
      label: '1 mars',
    };

    const points: GiftCardDailyPoint[] = [leapDay, nextDay];

    expect(valueForMode(leapDay, 'cumulative')).toEqual({
      compare: 0,
      current: 294,
    });
    expect(valueForMode(nextDay, 'volume')).toEqual({
      compare: 531,
      current: 1303,
    });
    expect(valueForMode(nextDay, 'count')).toEqual({
      compare: 4,
      current: 9,
    });

    expect(findPeakPoint(points, 'volume')).toEqual({
      index: 1,
      label: '1 mars',
      value: 1303,
    });
    expect(findPeakPoint(points, 'count')).toEqual({
      index: 1,
      label: '1 mars',
      value: 9,
    });
    expect(findPeakPoint([], 'volume')).toBeNull();
  });

  test('computeBarWidthPct clamps safely and guards divide-by-zero', () => {
    expect(computeBarWidthPct(100, 0)).toBe(0);
    expect(computeBarWidthPct(0, 500)).toBe(0);
    expect(computeBarWidthPct(250, 500)).toBe(50);
    expect(computeBarWidthPct(750, 500)).toBe(100);
  });

  test('formatChartAxisLabel and separateLabelPairY prevent label overlap', () => {
    expect(formatChartAxisLabel('2026-12-03', 0, true)).toContain('3');
    expect(formatChartAxisLabel('2026-12-04', 1, true)).toBe('4');
    expect(formatChartAxisLabel('2026-12-04', 1, false)).toContain('4');

    const separated = separateLabelPairY(100, 102, 20, 220, 16);

    expect(
      Math.abs(separated.primary - separated.secondary)
    ).toBeGreaterThanOrEqual(16);
    expect(separated.primary).toBeGreaterThanOrEqual(20);
    expect(separated.secondary).toBeLessThanOrEqual(220);

    const reversed = separateLabelPairY(104, 100, 20, 220, 16);

    expect(reversed.primary - reversed.secondary).toBeGreaterThanOrEqual(16);
  });
});
