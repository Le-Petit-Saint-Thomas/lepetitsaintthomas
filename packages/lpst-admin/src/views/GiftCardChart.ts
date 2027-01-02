import type { Html } from 'effect/ui/html';

import type {
  GiftCardAnalyticsPeriod,
  GiftCardChartMode,
  GiftCardDailyPoint,
} from '../domain/models.ts';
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
} from '../lib/gift-card-analytics.ts';
import type { PeakPoint } from '../lib/gift-card-analytics.ts';
import { cx } from '../ui/Primitives.ts';

export interface GiftCardChartOptions<M> {
  readonly activeIndex: number | null;
  readonly daily: readonly GiftCardDailyPoint[];
  readonly mode: GiftCardChartMode;
  readonly onChangeMode: (mode: GiftCardChartMode) => M;
  readonly onHoverIndex: (index: number | null) => M;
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
const GRADIENT_ID = 'gift-card-cumulative-gradient';

const MODE_OPTIONS: readonly {
  readonly id: GiftCardChartMode;
  readonly label: string;
}[] = [
  { id: 'cumulative', label: 'Cumulé (€)' },
  { id: 'volume', label: 'Volume (€)' },
  { id: 'count', label: 'Bons (#)' },
];

const MODE_TITLES: Readonly<Record<GiftCardChartMode, string>> = {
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
  mode: GiftCardChartMode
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

const formatYAxisTick = (tick: number, mode: GiftCardChartMode): string =>
  mode === 'count' ? formatInt(tick) : formatCompactEurAxis(tick);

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

const CumulativeSeries = <M>(
  h: Html.H<M>,
  daily: readonly GiftCardDailyPoint[],
  maxVal: number,
  activeIndex: number | null
) => {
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

  return h.g.children(
    h.defs.children(
      h.linearGradient
        .attrs({ id: GRADIENT_ID, x1: '0', x2: '0', y1: '0', y2: '1' })
        .children(
          h.stop.attrs({
            offset: '0%',
            'stop-color': COLOR_CURRENT,
            'stop-opacity': '0.16',
          }),
          h.stop.attrs({
            offset: '100%',
            'stop-color': COLOR_CURRENT,
            'stop-opacity': '0.01',
          })
        )
    ),
    areaPoints !== null &&
      h.polygon.attrs({
        fill: `url(#${GRADIENT_ID})`,
        points: areaPoints,
      }),
    total > 1 &&
      h.polyline.attrs({
        fill: 'none',
        points: comparePolyline,
        stroke: COLOR_COMPARE,
        'stroke-dasharray': '5 3',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-width': '2.1',
      }),
    total > 1 &&
      h.polyline.attrs({
        fill: 'none',
        points: currentPolyline,
        stroke: COLOR_CURRENT,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'stroke-width': '2.6',
      }),
    activeCoord !== undefined &&
      h.line.attrs({
        stroke: COLOR_CURRENT,
        'stroke-dasharray': '3 3',
        'stroke-opacity': '0.35',
        x1: String(activeCoord.x),
        x2: String(activeCoord.x),
        y1: String(PAD_TOP),
        y2: String(baselineY),
      }),
    daily.map((point, index) => {
      const isActive = activeIndex === index;
      const isEdge = index === 0 || index === total - 1;

      if (!showAllDots && !isActive && !isEdge) {
        return false;
      }

      const currentCoord = currentCoords.at(index);
      const compareCoord = compareCoords.at(index);

      if (currentCoord === undefined || compareCoord === undefined) {
        return false;
      }

      return h.g.key(point.currentDate).children(
        h.circle.attrs({
          cx: String(compareCoord.x),
          cy: String(compareCoord.y),
          fill: COLOR_COMPARE,
          r: isActive ? '4.5' : '2.8',
          stroke: '#ffffff',
          'stroke-width': isActive ? '1.5' : '0',
        }),
        h.circle.attrs({
          cx: String(currentCoord.x),
          cy: String(currentCoord.y),
          fill: COLOR_CURRENT,
          r: isActive ? '5' : '3.2',
          stroke: '#ffffff',
          'stroke-width': isActive ? '1.5' : '0',
        })
      );
    }),
    lastPoint !== undefined &&
      lastCurrentCoord !== undefined &&
      calloutYs !== null &&
      h.g.children(
        h.svgText
          .attrs({
            fill: COLOR_CURRENT,
            'font-size': '11',
            'font-weight': '700',
            'text-anchor': 'end',
            x: String(lastCurrentCoord.x - 6),
            y: String(calloutYs.primary),
          })
          .style({ fontVariantNumeric: 'tabular-nums' })
          .children(formatEur(lastPoint.currentCumulativeCents)),
        h.svgText
          .attrs({
            fill: COLOR_COMPARE,
            'font-size': '10.5',
            'font-weight': '600',
            'text-anchor': 'end',
            x: String(lastCurrentCoord.x - 6),
            y: String(calloutYs.secondary),
          })
          .style({ fontVariantNumeric: 'tabular-nums' })
          .children(formatEur(lastPoint.compareCumulativeCents))
      )
  );
};

const DailyBarsSeries = <M>(
  h: Html.H<M>,
  daily: readonly GiftCardDailyPoint[],
  maxVal: number,
  mode: 'volume' | 'count',
  activeIndex: number | null,
  peak: PeakPoint | null
) => {
  const total = daily.length;
  const step = PLOT_WIDTH / Math.max(1, total);
  const barWidth = Math.max(1.5, Math.min(14, step * 0.35));
  const gap = Math.max(1, Math.min(3, step * 0.08));
  const baselineY = yPosOf(0, maxVal);

  return h.g.children(
    daily.map((point, index) => {
      const centerX = xCenterOf(index, total);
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

      return h.g.key(point.currentDate).children(
        isActive &&
          h.rect.attrs({
            fill: COLOR_CURRENT,
            'fill-opacity': '0.07',
            height: String(PLOT_HEIGHT),
            width: String(step),
            x: String(PAD_LEFT + step * index),
            y: String(PAD_TOP),
          }),
        h.rect.attrs({
          fill: COLOR_COMPARE,
          'fill-opacity': isActive ? '0.95' : '0.72',
          height: String(compareHeight),
          width: String(barWidth),
          x: String(centerX - barWidth - gap / 2),
          y: String(compareY),
        }),
        h.rect.attrs({
          fill: COLOR_CURRENT,
          'fill-opacity': isActive ? '1' : '0.92',
          height: String(currentHeight),
          width: String(barWidth),
          x: String(centerX + gap / 2),
          y: String(currentY),
        }),
        isPeak &&
          h.svgText
            .attrs({
              fill: COLOR_CURRENT,
              'font-size': '10',
              'font-weight': '700',
              'text-anchor': 'middle',
              x: String(centerX + gap / 2 + barWidth / 2),
              y: String(Math.max(CALLOUT_MIN_Y, currentY - 6)),
            })
            .style({ fontVariantNumeric: 'tabular-nums' })
            .children(peakLabel)
      );
    })
  );
};

const footerDeltaOf = (
  mode: GiftCardChartMode,
  point: GiftCardDailyPoint
): string => {
  if (mode === 'cumulative') {
    return `Écart cumulé : ${formatSignedEur(point.currentCumulativeCents - point.compareCumulativeCents)}`;
  }

  if (mode === 'count') {
    return `Écart du jour : ${formatSignedCardDelta(point.currentCount - point.compareCount)}`;
  }

  return `Écart du jour : ${formatSignedEur(point.currentVolumeCents - point.compareVolumeCents)}`;
};

const ChartTooltip = <M>(
  h: Html.H<M>,
  activeIndex: number,
  point: GiftCardDailyPoint,
  total: number,
  mode: GiftCardChartMode,
  currentLabel: string,
  compareLabel: string
) => {
  const ratio = (activeIndex + 0.5) / Math.max(1, total);
  const alignRight = ratio > 0.58;
  const xPercent = ((PAD_LEFT + PLOT_WIDTH * ratio) / CHART_WIDTH) * 100;

  const positionStyle = alignRight
    ? { right: `${Math.max(1.5, 100 - xPercent + 1.5).toFixed(2)}%` }
    : { left: `${Math.max(1.5, xPercent + 1.5).toFixed(2)}%` };

  return h.output
    .attr('aria-live', 'polite')
    .style(positionStyle)
    .class(
      'bg-ink pointer-events-none absolute top-2 z-20 block min-w-52 border border-white/15 px-3 py-2.5 text-white shadow-lg'
    )
    .children(
      h.p
        .class('font-barlow text-xs font-semibold')
        .children(formatFrenchDateFull(point.currentDate)),
      h.p
        .class('font-barlow text-[11px] text-white/65')
        .children(
          point.compareDate === null
            ? `Pas d'équivalent en ${compareLabel}`
            : `vs ${formatFrenchDateFull(point.compareDate)}`
        ),
      h.div
        .class(
          'mt-2 flex flex-col gap-1 border-t border-white/15 pt-2 text-[11px] tabular-nums'
        )
        .children(
          h.div
            .class('flex items-center justify-between gap-3')
            .children(
              h.span
                .class('inline-flex items-center gap-1.5 text-white/90')
                .children(
                  h.span
                    .attr('aria-hidden', 'true')
                    .class('bg-primary inline-block size-2'),
                  currentLabel
                ),
              h.span
                .class('font-semibold')
                .children(
                  mode === 'cumulative'
                    ? formatEur(point.currentCumulativeCents)
                    : `${formatCardCount(point.currentCount)} · ${formatEur(point.currentVolumeCents)}`
                )
            ),
          h.div
            .class('flex items-center justify-between gap-3')
            .children(
              h.span
                .class('inline-flex items-center gap-1.5 text-white/75')
                .children(
                  h.span
                    .attr('aria-hidden', 'true')
                    .class('bg-sage inline-block size-2'),
                  compareLabel
                ),
              h.span
                .class('text-white/80')
                .children(
                  mode === 'cumulative'
                    ? formatEur(point.compareCumulativeCents)
                    : `${formatCardCount(point.compareCount)} · ${formatEur(point.compareVolumeCents)}`
                )
            ),
          mode === 'cumulative' &&
            h.p
              .class('mt-0.5 text-[10.5px] text-white/70')
              .children(
                `Jour : ${formatCardCount(point.currentCount)} (${formatEur(point.currentVolumeCents)}) vs ${formatCardCount(point.compareCount)} (${formatEur(point.compareVolumeCents)})`
              ),
          mode !== 'cumulative' &&
            h.p
              .class('mt-0.5 text-[10.5px] text-white/70')
              .children(
                `Cumul : ${formatEur(point.currentCumulativeCents)} vs ${formatEur(point.compareCumulativeCents)}`
              ),
          h.p
            .class(
              'mt-1 border-t border-white/15 pt-1 text-[11px] font-semibold text-white'
            )
            .children(footerDeltaOf(mode, point))
        )
    );
};

export const GiftCardChart = <M>(
  h: Html.H<M>,
  options: GiftCardChartOptions<M>
) => {
  const { activeIndex, daily, mode, onChangeMode, onHoverIndex, period } =
    options;
  const currentLabel = formatSeriesYearLabel(period.from, period.to);
  const compareLabel = formatSeriesYearLabel(
    period.compareFrom,
    period.compareTo
  );
  const scale = computeNiceScale(maxSeriesValue(daily, mode), 4, {
    integerOnly: mode === 'count',
  });
  const singleMonth = isSameMonthWindow(daily);
  const axisIndices = computeAxisTickIndices(
    daily.length,
    singleMonth ? 14 : 10
  );
  const peak = mode === 'cumulative' ? null : findPeakPoint(daily, mode);
  const activePoint = activeIndex === null ? undefined : daily.at(activeIndex);

  const overlayInsetStyle = {
    bottom: `${((PAD_BOTTOM / CHART_HEIGHT) * 100).toFixed(3)}%`,
    left: `${((PAD_LEFT / CHART_WIDTH) * 100).toFixed(3)}%`,
    right: `${((PAD_RIGHT / CHART_WIDTH) * 100).toFixed(3)}%`,
    top: `${((PAD_TOP / CHART_HEIGHT) * 100).toFixed(3)}%`,
  };

  return h.section
    .attr('aria-label', 'Graphique de comparaison annuelle')
    .class('border-border border bg-white p-5 md:p-6')
    .children(
      h.div
        .class('mb-4 flex flex-wrap items-center justify-between gap-3')
        .children(
          h.div.children(
            h.h2
              .class('text-foreground font-serif text-xl italic')
              .children(MODE_TITLES[mode]),
            h.p
              .class('font-barlow text-muted-foreground mt-0.5 text-xs')
              .children(
                `${formatPeriodRangeLabel(period.from, period.to)} (${compareLabel} vs ${currentLabel})`
              )
          ),
          h.div.class('flex flex-wrap items-center gap-4').children(
            h.div
              .class(
                'font-barlow text-muted-foreground flex items-center gap-3.5 text-xs'
              )
              .children(
                h.span
                  .class('inline-flex items-center gap-1.5')
                  .children(
                    h.span
                      .attr('aria-hidden', 'true')
                      .class('bg-sage/75 inline-block size-2.5'),
                    compareLabel
                  ),
                h.span
                  .class('inline-flex items-center gap-1.5')
                  .children(
                    h.span
                      .attr('aria-hidden', 'true')
                      .class('bg-primary inline-block size-2.5'),
                    currentLabel
                  )
              ),
            h.div
              .attrs({
                'aria-label': "Mode d'affichage du graphique",
                role: 'tablist',
              })
              .class('border-border bg-cream inline-flex border p-0.5')
              .children(
                MODE_OPTIONS.map((option) => {
                  const selected = mode === option.id;

                  return h.button
                    .key(option.id)
                    .attrs({
                      'aria-controls': 'gift-card-chart-panel',
                      'aria-selected': selected ? 'true' : 'false',
                      id: `gift-card-chart-tab-${option.id}`,
                      role: 'tab',
                      type: 'button',
                    })
                    .class(
                      cx(
                        'font-barlow focus-visible:ring-ring cursor-pointer px-3 py-1 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none',
                        selected
                          ? 'border-border text-foreground border bg-white'
                          : 'text-muted-foreground hover:text-foreground border border-transparent'
                      )
                    )
                    .on('click', onChangeMode(option.id))
                    .children(option.label);
                })
              )
          )
        ),
      h.div
        .attrs({
          'aria-labelledby': `gift-card-chart-tab-${mode}`,
          id: 'gift-card-chart-panel',
          role: 'tabpanel',
        })
        .class('overflow-x-auto')
        .children(
          h.div
            .class('relative min-w-[560px]')
            .on('pointerleave', onHoverIndex(null))
            .children(
              h.svg
                .attrs({
                  'aria-label': `${MODE_TITLES[mode]} : comparaison ${compareLabel} contre ${currentLabel}`,
                  role: 'img',
                  viewBox: `0 0 ${String(CHART_WIDTH)} ${String(CHART_HEIGHT)}`,
                })
                .class('font-barlow block h-auto w-full select-none')
                .children(
                  scale.ticks.map((tick) => {
                    const y = yPosOf(tick, scale.max);

                    return h.g.key(String(tick)).children(
                      h.line.attrs({
                        stroke: COLOR_GRID,
                        'stroke-dasharray': tick === 0 ? undefined : '3 3',
                        x1: String(PAD_LEFT),
                        x2: String(CHART_WIDTH - PAD_RIGHT),
                        y1: String(y),
                        y2: String(y),
                      }),
                      h.svgText
                        .attrs({
                          fill: COLOR_AXIS,
                          'font-size': '10.5',
                          'text-anchor': 'end',
                          x: String(PAD_LEFT - 8),
                          y: String(y + 3.5),
                        })
                        .style({ fontVariantNumeric: 'tabular-nums' })
                        .children(formatYAxisTick(tick, mode))
                    );
                  }),
                  mode === 'cumulative' &&
                    CumulativeSeries(h, daily, scale.max, activeIndex),
                  mode !== 'cumulative' &&
                    DailyBarsSeries(
                      h,
                      daily,
                      scale.max,
                      mode,
                      activeIndex,
                      peak
                    ),
                  daily.map((point, index) => {
                    if (!axisIndices.has(index)) {
                      return false;
                    }

                    const centerX = xCenterOf(index, daily.length);

                    return h.svgText
                      .key(point.currentDate)
                      .attrs({
                        fill:
                          activeIndex === index ? COLOR_CURRENT : COLOR_AXIS,
                        'font-size': '10.5',
                        'font-weight': activeIndex === index ? '600' : '400',
                        'text-anchor': 'middle',
                        x: String(centerX),
                        y: String(CHART_HEIGHT - 8),
                      })
                      .style({ fontVariantNumeric: 'tabular-nums' })
                      .children(
                        formatChartAxisLabel(
                          point.currentDate,
                          index,
                          singleMonth
                        )
                      );
                  })
                ),
              daily.length > 0 &&
                h.div
                  .style(overlayInsetStyle)
                  .class('absolute flex items-stretch')
                  .children(
                    daily.map((point, index) => {
                      const label = `${formatFrenchDateFull(point.currentDate)} : ${formatCardCount(point.currentCount)}, ${formatEur(point.currentVolumeCents)} (cumul ${formatEur(point.currentCumulativeCents)}) contre ${formatCardCount(point.compareCount)}, ${formatEur(point.compareVolumeCents)}`;

                      return h.button
                        .key(point.currentDate)
                        .attrs({ 'aria-label': label, type: 'button' })
                        .class(
                          'focus-visible:outline-primary h-full flex-1 bg-transparent focus-visible:outline-1'
                        )
                        .on('pointerenter', onHoverIndex(index))
                        .on('focus', onHoverIndex(index))
                        .on('blur', onHoverIndex(null));
                    })
                  ),
              activePoint !== undefined &&
                activeIndex !== null &&
                ChartTooltip(
                  h,
                  activeIndex,
                  activePoint,
                  daily.length,
                  mode,
                  currentLabel,
                  compareLabel
                )
            )
        )
    );
};
