'use client';

import type {
  GiftCardAnalyticsPeriod,
  GiftCardDailyPoint,
} from 'lpst-api-hooks/types';
import { useId, useMemo, useState } from 'react';

import {
  computeAxisTickIndices,
  computeNiceScale,
  findPeakPoint,
  formatCardCount,
  formatChartAxisLabel,
  formatCompactEurAxis,
  formatEur,
  formatFrenchDateFull,
  formatInt,
  formatPeriodRangeLabel,
  formatSeriesYearLabel,
  formatSignedCardDelta,
  formatSignedEur,
  parseIsoDateParts,
  separateLabelPairY,
  valueForMode,
} from '@/lib/gift-card-analytics';
import type { ChartMode, PeakPoint } from '@/lib/gift-card-analytics';

interface ComparisonChartProps {
  readonly daily: readonly GiftCardDailyPoint[];
  readonly mode: ChartMode;
  readonly onChangeMode: (mode: ChartMode) => void;
  readonly period: GiftCardAnalyticsPeriod;
}

const CHART_WIDTH = 720;
const CHART_HEIGHT = 260;
const PAD_TOP = 24;
const CALLOUT_MIN_Y = 12;
const PAD_RIGHT = 18;
const PAD_BOTTOM = 30;
const PAD_LEFT = 58;
const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

const COLOR_CURRENT = '#c25e1c';
const COLOR_COMPARE = '#778d6c';
const COLOR_GRID = '#e6ddd3';
const COLOR_AXIS = '#7a6f6a';

const MODE_OPTIONS: readonly {
  readonly id: ChartMode;
  readonly label: string;
}[] = [
  { id: 'cumulative', label: 'Cumulé (€)' },
  { id: 'volume', label: 'Volume (€)' },
  { id: 'count', label: 'Bons (#)' },
];

const MODE_TITLES: Readonly<Record<ChartMode, string>> = {
  count: 'Bons vendus par jour',
  cumulative: 'Évolution cumulée (€)',
  volume: 'Volume quotidien (€)',
};

const xCenterOf = (index: number, total: number): number => {
  if (total <= 1) {
    return PAD_LEFT + PLOT_WIDTH / 2;
  }

  return PAD_LEFT + (PLOT_WIDTH / total) * (index + 0.5);
};

const yPosOf = (value: number, maxVal: number): number => {
  if (maxVal <= 0) {
    return PAD_TOP + PLOT_HEIGHT;
  }

  return PAD_TOP + PLOT_HEIGHT - (value / maxVal) * PLOT_HEIGHT;
};

const maxSeriesValue = (
  daily: readonly GiftCardDailyPoint[],
  mode: ChartMode
): number => {
  let maxVal = 0;

  for (const point of daily) {
    const { compare, current } = valueForMode(point, mode);

    if (current > maxVal) {
      maxVal = current;
    }

    if (compare > maxVal) {
      maxVal = compare;
    }
  }

  return maxVal;
};

const formatYAxisTick = (tick: number, mode: ChartMode): string => {
  if (mode === 'count') {
    return formatInt(tick);
  }

  return formatCompactEurAxis(tick);
};

const isSameMonthWindow = (daily: readonly GiftCardDailyPoint[]): boolean => {
  const [first] = daily;
  const last = daily.at(-1);

  if (first === undefined || last === undefined) {
    return true;
  }

  const start = parseIsoDateParts(first.currentDate);
  const end = parseIsoDateParts(last.currentDate);

  return start.year === end.year && start.month === end.month;
};

const CumulativeSeries = ({
  activeIndex,
  daily,
  gradientId,
  maxVal,
}: {
  readonly activeIndex: number | null;
  readonly daily: readonly GiftCardDailyPoint[];
  readonly gradientId: string;
  readonly maxVal: number;
}) => {
  const total = daily.length;
  const baselineY = yPosOf(0, maxVal);
  const showAllDots = total <= 35;

  const currentCoords = daily.map((point, index) => ({
    x: xCenterOf(index, total),
    y: yPosOf(point.currentCumulativeCents / 100, maxVal),
  }));

  const compareCoords = daily.map((point, index) => ({
    x: xCenterOf(index, total),
    y: yPosOf(point.compareCumulativeCents / 100, maxVal),
  }));

  const currentPolyline = currentCoords
    .map((coord) => `${coord.x.toFixed(1)},${coord.y.toFixed(1)}`)
    .join(' ');

  const comparePolyline = compareCoords
    .map((coord) => `${coord.x.toFixed(1)},${coord.y.toFixed(1)}`)
    .join(' ');

  const [firstCoord] = currentCoords;
  const lastCurrentCoord = currentCoords.at(-1);
  const lastCompareCoord = compareCoords.at(-1);
  const lastPoint = daily.at(-1);

  const areaPoints =
    firstCoord !== undefined && lastCurrentCoord !== undefined && total > 1
      ? `${firstCoord.x.toFixed(1)},${baselineY.toFixed(1)} ${currentPolyline} ${lastCurrentCoord.x.toFixed(1)},${baselineY.toFixed(1)}`
      : null;

  const calloutYs =
    lastCurrentCoord !== undefined && lastCompareCoord !== undefined
      ? separateLabelPairY(
          lastCurrentCoord.y - 8,
          lastCompareCoord.y - 8,
          CALLOUT_MIN_Y,
          baselineY - 6
        )
      : null;

  const activeCoord =
    activeIndex === null ? undefined : currentCoords.at(activeIndex);

  return (
    <g>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={COLOR_CURRENT} stopOpacity="0.16" />
          <stop offset="100%" stopColor={COLOR_CURRENT} stopOpacity="0.01" />
        </linearGradient>
      </defs>

      {areaPoints !== null && (
        <polygon points={areaPoints} fill={`url(#${gradientId})`} />
      )}

      {total > 1 && (
        <>
          <polyline
            points={comparePolyline}
            fill="none"
            stroke={COLOR_COMPARE}
            strokeWidth={2.1}
            strokeDasharray="5 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={currentPolyline}
            fill="none"
            stroke={COLOR_CURRENT}
            strokeWidth={2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}

      {activeCoord !== undefined && (
        <line
          x1={activeCoord.x}
          y1={PAD_TOP}
          x2={activeCoord.x}
          y2={baselineY}
          stroke={COLOR_CURRENT}
          strokeOpacity={0.35}
          strokeDasharray="3 3"
        />
      )}

      {daily.map((point, index) => {
        const isActive = activeIndex === index;
        const isEdge = index === 0 || index === total - 1;

        if (!showAllDots && !isActive && !isEdge) {
          return null;
        }

        const currentCoord = currentCoords.at(index);
        const compareCoord = compareCoords.at(index);

        if (currentCoord === undefined || compareCoord === undefined) {
          return null;
        }

        return (
          <g key={point.currentDate}>
            <circle
              cx={compareCoord.x}
              cy={compareCoord.y}
              r={isActive ? 4.5 : 2.8}
              fill={COLOR_COMPARE}
              stroke="#ffffff"
              strokeWidth={isActive ? 1.5 : 0}
            />
            <circle
              cx={currentCoord.x}
              cy={currentCoord.y}
              r={isActive ? 5 : 3.2}
              fill={COLOR_CURRENT}
              stroke="#ffffff"
              strokeWidth={isActive ? 1.5 : 0}
            />
          </g>
        );
      })}

      {lastPoint !== undefined &&
        lastCurrentCoord !== undefined &&
        calloutYs !== null && (
          <g>
            <text
              x={lastCurrentCoord.x - 6}
              y={calloutYs.primary}
              textAnchor="end"
              fontSize={11}
              fontWeight={700}
              fill={COLOR_CURRENT}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatEur(lastPoint.currentCumulativeCents)}
            </text>
            <text
              x={lastCurrentCoord.x - 6}
              y={calloutYs.secondary}
              textAnchor="end"
              fontSize={10.5}
              fontWeight={600}
              fill={COLOR_COMPARE}
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {formatEur(lastPoint.compareCumulativeCents)}
            </text>
          </g>
        )}
    </g>
  );
};

const DailyBarsSeries = ({
  activeIndex,
  daily,
  maxVal,
  mode,
  peak,
}: {
  readonly activeIndex: number | null;
  readonly daily: readonly GiftCardDailyPoint[];
  readonly maxVal: number;
  readonly mode: 'volume' | 'count';
  readonly peak: PeakPoint | null;
}) => {
  const total = daily.length;
  const step = PLOT_WIDTH / Math.max(1, total);
  const barWidth = Math.max(1.5, Math.min(14, step * 0.35));
  const gap = Math.max(1, Math.min(3, step * 0.08));
  const baselineY = yPosOf(0, maxVal);

  return (
    <g>
      {daily.map((point, index) => {
        const cx = xCenterOf(index, total);
        const { compare, current } = valueForMode(point, mode);
        const compareY = yPosOf(compare, maxVal);
        const currentY = yPosOf(current, maxVal);
        const compareHeight = Math.max(0, baselineY - compareY);
        const currentHeight = Math.max(0, baselineY - currentY);
        const isActive = activeIndex === index;
        const isPeak = peak !== null && peak.index === index;

        const peakLabel =
          mode === 'volume'
            ? formatEur(point.currentVolumeCents)
            : formatInt(point.currentCount);

        return (
          <g key={point.currentDate}>
            {isActive && (
              <rect
                x={PAD_LEFT + step * index}
                y={PAD_TOP}
                width={step}
                height={PLOT_HEIGHT}
                fill={COLOR_CURRENT}
                fillOpacity={0.07}
              />
            )}
            <rect
              x={cx - barWidth - gap / 2}
              y={compareY}
              width={barWidth}
              height={compareHeight}
              fill={COLOR_COMPARE}
              fillOpacity={isActive ? 0.95 : 0.72}
            />
            <rect
              x={cx + gap / 2}
              y={currentY}
              width={barWidth}
              height={currentHeight}
              fill={COLOR_CURRENT}
              fillOpacity={isActive ? 1 : 0.92}
            />
            {isPeak && (
              <text
                x={cx + gap / 2 + barWidth / 2}
                y={Math.max(CALLOUT_MIN_Y, currentY - 6)}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                fill={COLOR_CURRENT}
                style={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {peakLabel}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
};

const ChartTooltip = ({
  activeIndex,
  compareLabel,
  currentLabel,
  mode,
  point,
  total,
}: {
  readonly activeIndex: number;
  readonly compareLabel: string;
  readonly currentLabel: string;
  readonly mode: ChartMode;
  readonly point: GiftCardDailyPoint;
  readonly total: number;
}) => {
  const ratio = (activeIndex + 0.5) / Math.max(1, total);
  const alignRight = ratio > 0.58;
  const xPercent = ((PAD_LEFT + PLOT_WIDTH * ratio) / CHART_WIDTH) * 100;

  const positionStyle: React.CSSProperties = alignRight
    ? { right: `${Math.max(1.5, 100 - xPercent + 1.5).toFixed(2)}%` }
    : { left: `${Math.max(1.5, xPercent + 1.5).toFixed(2)}%` };

  const cumulDiffCents =
    point.currentCumulativeCents - point.compareCumulativeCents;

  const dailyDiffCents = point.currentVolumeCents - point.compareVolumeCents;
  const dailyDiffCount = point.currentCount - point.compareCount;

  const getFooterDelta = (): string => {
    if (mode === 'cumulative') {
      return `Écart cumulé : ${formatSignedEur(cumulDiffCents)}`;
    }

    if (mode === 'count') {
      return `Écart du jour : ${formatSignedCardDelta(dailyDiffCount)}`;
    }

    return `Écart du jour : ${formatSignedEur(dailyDiffCents)}`;
  };

  return (
    <output
      aria-live="polite"
      style={positionStyle}
      className="bg-ink pointer-events-none absolute top-2 z-20 block min-w-52 border border-white/15 px-3 py-2.5 text-white shadow-lg"
    >
      <p className="font-barlow text-xs font-semibold">
        {formatFrenchDateFull(point.currentDate)}
      </p>
      <p className="font-barlow text-[11px] text-white/65">
        {point.compareDate === null
          ? `Pas d'équivalent en ${compareLabel}`
          : `vs ${formatFrenchDateFull(point.compareDate)}`}
      </p>

      <div className="mt-2 flex flex-col gap-1 border-t border-white/15 pt-2 text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-white/90">
            <span
              aria-hidden="true"
              className="bg-primary inline-block size-2"
            />
            {currentLabel}
          </span>
          <span className="font-semibold">
            {mode === 'cumulative'
              ? formatEur(point.currentCumulativeCents)
              : `${formatCardCount(point.currentCount)} · ${formatEur(point.currentVolumeCents)}`}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-white/75">
            <span aria-hidden="true" className="bg-sage inline-block size-2" />
            {compareLabel}
          </span>
          <span className="text-white/80">
            {mode === 'cumulative'
              ? formatEur(point.compareCumulativeCents)
              : `${formatCardCount(point.compareCount)} · ${formatEur(point.compareVolumeCents)}`}
          </span>
        </div>

        {mode === 'cumulative' ? (
          <p className="mt-0.5 text-[10.5px] text-white/70">
            Jour : {formatCardCount(point.currentCount)} (
            {formatEur(point.currentVolumeCents)}) vs{' '}
            {formatCardCount(point.compareCount)} (
            {formatEur(point.compareVolumeCents)})
          </p>
        ) : (
          <p className="mt-0.5 text-[10.5px] text-white/70">
            Cumul : {formatEur(point.currentCumulativeCents)} vs{' '}
            {formatEur(point.compareCumulativeCents)}
          </p>
        )}

        <p className="mt-1 border-t border-white/15 pt-1 text-[11px] font-semibold text-white">
          {getFooterDelta()}
        </p>
      </div>
    </output>
  );
};

export const ComparisonChart = ({
  daily,
  mode,
  onChangeMode,
  period,
}: ComparisonChartProps) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const gradientId = useId();
  const titleId = useId();

  const currentLabel = formatSeriesYearLabel(period.from, period.to);

  const compareLabel = formatSeriesYearLabel(
    period.compareFrom,
    period.compareTo
  );

  const scale = useMemo(
    () =>
      computeNiceScale(maxSeriesValue(daily, mode), 4, {
        integerOnly: mode === 'count',
      }),
    [daily, mode]
  );

  const singleMonth = useMemo(() => isSameMonthWindow(daily), [daily]);

  const axisIndices = useMemo(
    () => computeAxisTickIndices(daily.length, singleMonth ? 14 : 10),
    [daily.length, singleMonth]
  );

  const peak = useMemo(
    () => (mode === 'cumulative' ? null : findPeakPoint(daily, mode)),
    [daily, mode]
  );

  const activePoint = activeIndex === null ? undefined : daily.at(activeIndex);

  const overlayInsetStyle: React.CSSProperties = {
    bottom: `${((PAD_BOTTOM / CHART_HEIGHT) * 100).toFixed(3)}%`,
    left: `${((PAD_LEFT / CHART_WIDTH) * 100).toFixed(3)}%`,
    right: `${((PAD_RIGHT / CHART_WIDTH) * 100).toFixed(3)}%`,
    top: `${((PAD_TOP / CHART_HEIGHT) * 100).toFixed(3)}%`,
  };

  return (
    <section
      aria-label="Graphique de comparaison annuelle"
      className="border-border border bg-white p-5 md:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-foreground font-serif text-xl italic">
            {MODE_TITLES[mode]}
          </h2>
          <p className="font-barlow text-muted-foreground mt-0.5 text-xs">
            {formatPeriodRangeLabel(period.from, period.to)} ({compareLabel} vs{' '}
            {currentLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="font-barlow text-muted-foreground flex items-center gap-3.5 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="bg-sage/75 inline-block size-2.5"
              />
              {compareLabel}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="bg-primary inline-block size-2.5"
              />
              {currentLabel}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Mode d'affichage du graphique"
            className="border-border bg-cream inline-flex border p-0.5"
          >
            {MODE_OPTIONS.map((option) => {
              const selected = mode === option.id;

              return (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => onChangeMode(option.id)}
                  className={`font-barlow px-3 py-1 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-border text-foreground border bg-white'
                      : 'text-muted-foreground hover:text-foreground border border-transparent'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div
          className="relative min-w-[560px]"
          onMouseLeave={() => setActiveIndex(null)}
        >
          <svg
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
            aria-labelledby={titleId}
            className="font-barlow block h-auto w-full select-none"
          >
            <title id={titleId}>
              {`${MODE_TITLES[mode]} : comparaison ${compareLabel} contre ${currentLabel}`}
            </title>
            {scale.ticks.map((tick) => {
              const y = yPosOf(tick, scale.max);

              return (
                <g key={tick}>
                  <line
                    x1={PAD_LEFT}
                    y1={y}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y2={y}
                    stroke={COLOR_GRID}
                    strokeDasharray={tick === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={PAD_LEFT - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize={10.5}
                    fill={COLOR_AXIS}
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {formatYAxisTick(tick, mode)}
                  </text>
                </g>
              );
            })}

            {mode === 'cumulative' ? (
              <CumulativeSeries
                activeIndex={activeIndex}
                daily={daily}
                gradientId={gradientId}
                maxVal={scale.max}
              />
            ) : (
              <DailyBarsSeries
                activeIndex={activeIndex}
                daily={daily}
                maxVal={scale.max}
                mode={mode}
                peak={peak}
              />
            )}

            {daily.map((point, index) => {
              if (!axisIndices.has(index)) {
                return null;
              }

              const cx = xCenterOf(index, daily.length);

              return (
                <text
                  key={point.currentDate}
                  x={cx}
                  y={CHART_HEIGHT - 8}
                  textAnchor="middle"
                  fontSize={10.5}
                  fill={activeIndex === index ? COLOR_CURRENT : COLOR_AXIS}
                  fontWeight={activeIndex === index ? 600 : 400}
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatChartAxisLabel(point.currentDate, index, singleMonth)}
                </text>
              );
            })}
          </svg>

          {daily.length > 0 && (
            <div
              style={overlayInsetStyle}
              className="absolute flex items-stretch"
            >
              {daily.map((point, index) => {
                const label = `${formatFrenchDateFull(point.currentDate)} : ${formatCardCount(point.currentCount)}, ${formatEur(point.currentVolumeCents)} (cumul ${formatEur(point.currentCumulativeCents)}) contre ${formatCardCount(point.compareCount)}, ${formatEur(point.compareVolumeCents)}`;

                return (
                  <button
                    key={point.currentDate}
                    type="button"
                    aria-label={label}
                    onMouseEnter={() => setActiveIndex(index)}
                    onFocus={() => setActiveIndex(index)}
                    onBlur={() => setActiveIndex(null)}
                    className="focus-visible:outline-primary h-full flex-1 bg-transparent focus-visible:outline-1"
                  />
                );
              })}
            </div>
          )}

          {activePoint !== undefined && activeIndex !== null && (
            <ChartTooltip
              activeIndex={activeIndex}
              compareLabel={compareLabel}
              currentLabel={currentLabel}
              mode={mode}
              point={activePoint}
              total={daily.length}
            />
          )}
        </div>
      </div>
    </section>
  );
};
