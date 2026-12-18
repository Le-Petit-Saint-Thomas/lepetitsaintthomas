import type { Html } from 'effect/ui/html';

import type {
  GiftCardAnalyticsMeta,
  GiftCardAnalyticsPeriod,
  GiftCardAnalyticsResponse,
  GiftCardChartMode,
  GiftCardCoffretComparison,
  GiftCardDelta,
  GiftCardPeriodTotals,
  GiftCardPresetId,
} from '../domain/models.ts';
import {
  buildAvailableCompareYears,
  computeBarWidthPct,
  detectActivePreset,
  formatCardCount,
  formatEur,
  formatFrenchDateFull,
  formatInt,
  formatPeriodRangeLabel,
  formatSeriesYearLabel,
  formatSignedCardDelta,
  formatSignedEur,
  formatSignedInt,
  formatSignedPercent,
  getDeltaTone,
  MAX_ANALYTICS_RANGE_DAYS,
  PERIOD_PRESETS,
  yearOfIso,
} from '../lib/gift-card-analytics.ts';
import type { DeltaTone } from '../lib/gift-card-analytics.ts';
import {
  AdminButton,
  AdminIcon,
  AdminPageFrame,
  AdminSpinner,
  cx,
} from '../ui/Primitives.ts';
import { GiftCardChart } from './GiftCardChart.ts';

export interface GiftCardsViewOptions<M> {
  readonly activeHoverIndex: number | null;
  readonly analytics: GiftCardAnalyticsResponse | null;
  readonly chartMode: GiftCardChartMode;
  readonly compareYear: number;
  readonly error: string | null;
  readonly from: string;
  readonly loading: boolean;
  readonly onChangeChartMode: (mode: GiftCardChartMode) => M;
  readonly onChangeCompareYear: (year: number) => M;
  readonly onChangeFrom: (value: string) => M;
  readonly onChangeTo: (value: string) => M;
  readonly onHoverChartIndex: (index: number | null) => M;
  readonly onRetry: M;
  readonly onSelectPreset: (preset: GiftCardPresetId) => M;
  readonly rangeError: string | null;
  readonly to: string;
  readonly todayIso: string;
}

const DELTA_TONE_CLASSES: Readonly<Record<DeltaTone, string>> = {
  negative: 'border-destructive/30 bg-destructive/10 text-destructive',
  neutral: 'border-border bg-cream text-muted-foreground',
  positive: 'border-sage/35 bg-sage/15 text-[#3f5735]',
};

const DeltaBadge = <M>(h: Html.H<M>, pct: number | null) => {
  const tone = getDeltaTone(pct);

  return h.span
    .class(
      cx(
        'font-barlow inline-flex shrink-0 items-center border px-2 py-0.5 text-xs font-semibold tabular-nums',
        DELTA_TONE_CLASSES[tone]
      )
    )
    .children(formatSignedPercent(pct));
};

const KpiCards = <M>(
  h: Html.H<M>,
  compareYearLabel: string,
  comparison: GiftCardPeriodTotals,
  current: GiftCardPeriodTotals,
  delta: GiftCardDelta
) => {
  const cards = [
    {
      deltaPct: delta.countDeltaPct,
      label: 'Bons vendus',
      subtitle: `vs ${formatInt(comparison.count)} en ${compareYearLabel} (${formatSignedInt(delta.countDelta)})`,
      value: formatInt(current.count),
    },
    {
      deltaPct: delta.volumeDeltaPct,
      label: "Chiffre d'affaires",
      subtitle: `vs ${formatEur(comparison.volumeCents)} en ${compareYearLabel} (${formatSignedEur(delta.volumeDeltaCents)})`,
      value: formatEur(current.volumeCents),
    },
    {
      deltaPct: delta.averageDeltaPct,
      label: 'Panier moyen',
      subtitle: `vs ${formatEur(comparison.averageCents, { decimals: true })} en ${compareYearLabel} (${formatSignedEur(delta.averageDeltaCents, { decimals: true })})`,
      value: formatEur(current.averageCents, { decimals: true }),
    },
  ];

  return h.section
    .attr('aria-label', 'Indicateurs clés')
    .class('grid gap-4 md:grid-cols-3')
    .children(
      cards.map((card) =>
        h.div
          .key(card.label)
          .class(
            'border-border flex flex-col justify-between border bg-white p-5'
          )
          .children(
            h.p
              .class(
                'font-barlow text-muted-foreground text-[11px] font-semibold tracking-[0.14em] uppercase'
              )
              .children(card.label),
            h.div
              .class(
                'mt-2.5 flex flex-wrap items-baseline justify-between gap-2'
              )
              .children(
                h.p
                  .class(
                    'font-barlow text-foreground text-3xl font-semibold tracking-tight tabular-nums'
                  )
                  .children(card.value),
                DeltaBadge(h, card.deltaPct)
              ),
            h.p
              .class(
                'font-barlow text-muted-foreground mt-2 text-xs tabular-nums'
              )
              .children(card.subtitle)
          )
      )
    );
};

const maxCoffretVolumeCents = (
  items: readonly GiftCardCoffretComparison[]
): number => {
  let maxVolume = 0;

  for (const item of items) {
    if (item.currentVolumeCents > maxVolume) {
      maxVolume = item.currentVolumeCents;
    }

    if (item.compareVolumeCents > maxVolume) {
      maxVolume = item.compareVolumeCents;
    }
  }

  return maxVolume;
};

const CoffretBreakdown = <M>(
  h: Html.H<M>,
  items: readonly GiftCardCoffretComparison[],
  period: GiftCardAnalyticsPeriod
) => {
  const currentLabel = formatSeriesYearLabel(period.from, period.to);
  const compareLabel = formatSeriesYearLabel(
    period.compareFrom,
    period.compareTo
  );
  const maxVolume = maxCoffretVolumeCents(items);

  return h.section
    .attr('aria-label', 'Répartition par coffret')
    .class('border-border border bg-white p-5 md:p-6')
    .children(
      h.div
        .class('mb-5 flex flex-wrap items-baseline justify-between gap-3')
        .children(
          h.div.children(
            h.h2
              .class('text-foreground font-serif text-xl italic')
              .children('Répartition par coffret'),
            h.p
              .class('font-barlow text-muted-foreground mt-0.5 text-xs')
              .children(
                `${formatPeriodRangeLabel(period.from, period.to)} : ${compareLabel} vs ${currentLabel}`
              )
          ),
          h.div
            .class(
              'font-barlow text-muted-foreground flex items-center gap-4 text-xs'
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
            )
        ),
      items.length === 0 &&
        h.p
          .class('font-barlow text-muted-foreground py-6 text-center text-sm')
          .children('Aucun coffret vendu sur ces deux périodes.'),
      items.length > 0 &&
        h.div.class('divide-border/60 flex flex-col divide-y').children(
          items.map((item) => {
            const compareWidth = computeBarWidthPct(
              item.compareVolumeCents,
              maxVolume
            );
            const currentWidth = computeBarWidthPct(
              item.currentVolumeCents,
              maxVolume
            );

            return h.div
              .key(item.coffretType)
              .class('flex flex-col gap-2.5 py-4 first:pt-0 last:pb-0')
              .children(
                h.div
                  .class('flex flex-wrap items-center justify-between gap-2')
                  .children(
                    h.h3
                      .class(
                        'font-barlow text-foreground text-sm font-semibold'
                      )
                      .children(item.coffretType),
                    h.div
                      .class(
                        'font-barlow text-muted-foreground flex flex-wrap items-center gap-2.5 text-xs tabular-nums'
                      )
                      .children(
                        h.span.children(formatSignedCardDelta(item.countDelta)),
                        h.span
                          .class('text-foreground font-medium')
                          .children(formatSignedEur(item.volumeDeltaCents)),
                        DeltaBadge(h, item.volumeDeltaPct)
                      )
                  ),
                h.div
                  .class('flex flex-col gap-1.5')
                  .children(
                    h.div
                      .class('flex items-center gap-3')
                      .children(
                        h.span
                          .class(
                            'font-barlow text-muted-foreground w-12 shrink-0 text-[11px] tabular-nums'
                          )
                          .children(compareLabel),
                        h.div
                          .class('bg-cream h-2.5 flex-1 overflow-hidden')
                          .children(
                            h.div
                              .class(
                                'bg-sage/75 h-full transition-[width] duration-300'
                              )
                              .style({ width: `${compareWidth.toFixed(1)}%` })
                          ),
                        h.span
                          .class(
                            'font-barlow text-muted-foreground w-36 shrink-0 text-right text-xs tabular-nums'
                          )
                          .children(
                            `${formatCardCount(item.compareCount)} · ${formatEur(item.compareVolumeCents)}`
                          )
                      ),
                    h.div
                      .class('flex items-center gap-3')
                      .children(
                        h.span
                          .class(
                            'font-barlow text-foreground w-12 shrink-0 text-[11px] font-semibold tabular-nums'
                          )
                          .children(currentLabel),
                        h.div
                          .class('bg-cream h-2.5 flex-1 overflow-hidden')
                          .children(
                            h.div
                              .class(
                                'bg-primary h-full transition-[width] duration-300'
                              )
                              .style({ width: `${currentWidth.toFixed(1)}%` })
                          ),
                        h.span
                          .class(
                            'font-barlow text-foreground w-36 shrink-0 text-right text-xs font-semibold tabular-nums'
                          )
                          .children(
                            `${formatCardCount(item.currentCount)} · ${formatEur(item.currentVolumeCents)}`
                          )
                      )
                  )
              );
          })
        )
    );
};

const AnalyticsFootnote = <M>(h: Html.H<M>, meta: GiftCardAnalyticsMeta) => {
  const notes: string[] = [];

  if (meta.excludedInRange > 0) {
    const plural = meta.excludedInRange > 1;

    notes.push(
      `${String(meta.excludedInRange)} bon${plural ? 's' : ''} non valide${plural ? 's' : ''} (remboursé, annulé ou test) exclu${plural ? 's' : ''} des indicateurs sur cette période.`
    );
  }

  if (meta.unpricedInRange > 0) {
    const plural = meta.unpricedInRange > 1;

    notes.push(
      `${String(meta.unpricedInRange)} bon${plural ? 's' : ''} sans montant enregistré non comptabilisé${plural ? 's' : ''} dans le chiffre d'affaires.`
    );
  }

  return (
    notes.length > 0 &&
    h.p
      .class(
        'font-barlow text-muted-foreground border-border/60 border-t pt-3 text-xs'
      )
      .children(`Note : ${notes.join(' ')}`)
  );
};

const PeriodFilterBar = <M>(
  h: Html.H<M>,
  options: GiftCardsViewOptions<M>,
  activePreset: GiftCardPresetId | null,
  availableCompareYears: readonly number[]
) =>
  h.section
    .attr('aria-label', 'Filtres de période et comparaison')
    .class('border-border flex flex-col gap-2 border bg-white px-4 py-3')
    .children(
      h.div.class('flex flex-wrap items-center justify-between gap-3').children(
        h.div.class('flex flex-wrap items-center gap-2.5').children(
          h.div.class('flex flex-wrap items-center gap-1.5').children(
            PERIOD_PRESETS.map((preset) => {
              const isActive = activePreset === preset.id;

              return h.button
                .key(preset.id)
                .attrs({
                  'aria-pressed': isActive ? 'true' : 'false',
                  type: 'button',
                })
                .class(
                  cx(
                    'font-barlow inline-flex h-9 cursor-pointer items-center border px-3 text-xs font-semibold tracking-[0.06em] uppercase transition-colors',
                    isActive
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-cream/60 text-foreground/70 hover:border-primary/50 hover:text-foreground'
                  )
                )
                .on('click', options.onSelectPreset(preset.id))
                .children(preset.label);
            })
          ),
          h.span
            .attr('aria-hidden', 'true')
            .class('bg-border hidden h-5 w-px sm:inline-block'),
          h.div.class('flex flex-wrap items-center gap-2').children(
            h.div
              .class(
                'border-input bg-background font-barlow hover:border-primary/60 focus-within:border-ring focus-within:ring-ring/30 inline-flex h-9 items-center gap-1.5 border px-2.5 text-xs tabular-nums transition-colors focus-within:ring-2'
              )
              .children(
                AdminIcon(h, 'calendar', 'text-primary/80 size-3.5 shrink-0'),
                h.label
                  .attr('for', 'gift-card-from')
                  .class('sr-only')
                  .children('Date de début'),
                h.input
                  .attrs({
                    'aria-label': 'Date de début',
                    id: 'gift-card-from',
                    type: 'date',
                  })
                  .class(
                    'text-foreground bg-transparent text-xs font-medium outline-none'
                  )
                  .value(options.from)
                  .on('change', ({ value }) => options.onChangeFrom(value)),
                h.span
                  .attr('aria-hidden', 'true')
                  .class('text-muted-foreground')
                  .children('–'),
                h.label
                  .attr('for', 'gift-card-to')
                  .class('sr-only')
                  .children('Date de fin'),
                h.input
                  .attrs({
                    'aria-label': 'Date de fin',
                    id: 'gift-card-to',
                    type: 'date',
                  })
                  .class(
                    'text-foreground bg-transparent text-xs font-medium outline-none'
                  )
                  .value(options.to)
                  .on('change', ({ value }) => options.onChangeTo(value))
              ),
            h.div
              .class(
                'border-input bg-background font-barlow hover:border-primary/60 focus-within:border-ring focus-within:ring-ring/30 relative inline-flex h-9 items-center border transition-colors focus-within:ring-2'
              )
              .children(
                h.span
                  .attr('aria-hidden', 'true')
                  .class(
                    'text-muted-foreground pointer-events-none absolute left-3 text-xs font-normal select-none'
                  )
                  .children('vs'),
                h.select
                  .attrs({
                    'aria-label': 'Année de comparaison',
                    id: 'gift-card-compare-year',
                  })
                  .class(
                    'text-foreground h-full cursor-pointer appearance-none border-0 bg-transparent pr-7 pl-7.5 text-xs font-semibold tabular-nums outline-none'
                  )
                  .value(String(options.compareYear))
                  .on('change', ({ value }) => {
                    const parsed = Number(value);

                    return options.onChangeCompareYear(
                      Number.isInteger(parsed) ? parsed : options.compareYear
                    );
                  })
                  .children(
                    availableCompareYears.map((year) =>
                      h.option
                        .key(String(year))
                        .attr('value', String(year))
                        .children(String(year))
                    )
                  ),
                AdminIcon(
                  h,
                  'chevronDown',
                  'text-foreground/45 pointer-events-none absolute right-2.5 size-3.5 shrink-0'
                )
              )
          )
        ),
        options.loading &&
          options.analytics !== null &&
          h.span
            .class('font-barlow text-primary text-xs font-medium')
            .children('Actualisation…')
      ),
      options.rangeError !== null &&
        h.p
          .attr('role', 'alert')
          .class('font-barlow text-destructive text-xs')
          .children(
            `${options.rangeError} (maximum ${String(MAX_ANALYTICS_RANGE_DAYS)} jours).`
          )
    );

export const GiftCardsView = <M>(
  h: Html.H<M>,
  options: GiftCardsViewOptions<M>
) => {
  const activePreset =
    options.todayIso.length > 0 &&
    options.from.length > 0 &&
    options.to.length > 0
      ? detectActivePreset(
          { from: options.from, to: options.to },
          options.todayIso
        )
      : null;

  const currentParisYear =
    options.todayIso.length > 0
      ? yearOfIso(options.todayIso)
      : options.compareYear + 1;

  const availableCompareYears =
    options.from.length > 0
      ? buildAvailableCompareYears(
          options.from,
          options.analytics?.meta.availableYears ?? [],
          options.compareYear,
          currentParisYear
        )
      : [options.compareYear];

  const data = options.analytics;
  const hasEmptyData =
    data !== null && data.current.count === 0 && data.comparison.count === 0;
  const hasPopulatedData = data !== null && !hasEmptyData;

  return AdminPageFrame(h, {
    children: [
      h.div.class('flex flex-col gap-6').children(
        PeriodFilterBar(h, options, activePreset, availableCompareYears),
        options.error !== null &&
          h.div
            .class('border-border border bg-white py-10 text-center')
            .children(
              h.p
                .class('font-barlow text-destructive mb-4 text-sm')
                .children(
                  'Erreur lors du chargement des statistiques de bons cadeaux.'
                ),
              AdminButton(h, {
                children: ['Réessayer'],
                onPress: options.onRetry,
                size: 'sm',
                variant: 'outline',
              })
            ),
        options.error === null &&
          options.loading &&
          data === null &&
          h.div
            .class('border-border flex justify-center border bg-white py-20')
            .children(AdminSpinner(h)),
        options.error === null &&
          hasEmptyData &&
          h.div
            .class(
              'border-border flex flex-col items-center gap-3 border bg-white px-6 py-14 text-center'
            )
            .children(
              h.p
                .class('text-foreground font-serif text-xl italic')
                .children('Aucun bon cadeau sur ces deux périodes'),
              h.p
                .class('font-barlow text-muted-foreground max-w-md text-sm')
                .children(
                  data.meta.totalValidCards > 0 &&
                    data.meta.minDate !== null &&
                    data.meta.maxDate !== null
                    ? `Aucune vente enregistrée sur la fenêtre sélectionnée. Les ventes disponibles couvrent du ${formatFrenchDateFull(data.meta.minDate)} au ${formatFrenchDateFull(data.meta.maxDate)}.`
                    : "Aucune vente de bon cadeau n'est encore enregistrée dans la base de données."
                ),
              activePreset !== 'ytd' &&
                data.meta.totalValidCards > 0 &&
                AdminButton(h, {
                  children: ["Voir toute l'année"],
                  onPress: options.onSelectPreset('ytd'),
                  size: 'sm',
                  variant: 'outline',
                })
            ),
        options.error === null &&
          hasPopulatedData &&
          h.div.class('flex flex-col gap-6').children(
            KpiCards(
              h,
              formatSeriesYearLabel(
                data.period.compareFrom,
                data.period.compareTo
              ),
              data.comparison,
              data.current,
              data.delta
            ),
            GiftCardChart(h, {
              activeIndex: options.activeHoverIndex,
              daily: data.daily,
              mode: options.chartMode,
              onChangeMode: options.onChangeChartMode,
              onHoverIndex: options.onHoverChartIndex,
              period: data.period,
            }),
            CoffretBreakdown(h, data.byCoffret, data.period),
            AnalyticsFootnote(h, data.meta)
          )
      ),
    ],
    description:
      "Comparez l'évolution des ventes de coffrets cadeaux d'une année sur l'autre.",
    maxWidth: 'max-w-6xl',
    title: 'Bons cadeaux',
  });
};
