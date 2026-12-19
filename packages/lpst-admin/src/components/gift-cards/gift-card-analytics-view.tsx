'use client';

import { useGiftCardAnalytics } from 'lpst-api-hooks/gift-cards';
import type {
  GiftCardAnalyticsMeta,
  GiftCardAnalyticsParams,
  GiftCardAnalyticsResponse,
} from 'lpst-api-hooks/types';
import { Button } from 'lpst-ui/components/button';
import { Spinner } from 'lpst-ui/components/spinner';
import { useMemo, useState } from 'react';

import {
  buildAvailableCompareYears,
  defaultCompareYear,
  detectActivePreset,
  formatFrenchDateFull,
  formatSeriesYearLabel,
  isValidAnalyticsRange,
  parisTodayIso,
  resolvePeriodPreset,
  yearOfIso,
} from '@/lib/gift-card-analytics';
import type {
  ChartMode,
  DateRange,
  PeriodPresetId,
} from '@/lib/gift-card-analytics';

import { CoffretBreakdown } from './coffret-breakdown';
import { ComparisonChart } from './comparison-chart';
import { KpiCards } from './kpi-cards';
import { PeriodFilterBar } from './period-filter-bar';

const AnalyticsFootnote = ({
  meta,
}: {
  readonly meta: GiftCardAnalyticsMeta;
}) => {
  if (meta.excludedInRange <= 0 && meta.unpricedInRange <= 0) {
    return null;
  }

  const notes: string[] = [];

  if (meta.excludedInRange > 0) {
    const plural = meta.excludedInRange > 1;

    notes.push(
      `${meta.excludedInRange} bon${plural ? 's' : ''} non valide${plural ? 's' : ''} (remboursé, annulé ou test) exclu${plural ? 's' : ''} des indicateurs sur cette période.`
    );
  }

  if (meta.unpricedInRange > 0) {
    const plural = meta.unpricedInRange > 1;

    notes.push(
      `${meta.unpricedInRange} bon${plural ? 's' : ''} sans montant enregistré non comptabilisé${plural ? 's' : ''} dans le chiffre d'affaires.`
    );
  }

  return (
    <p className="font-barlow text-muted-foreground border-border/60 border-t pt-3 text-xs">
      Note : {notes.join(' ')}
    </p>
  );
};

const EmptyAnalyticsState = ({
  activePreset,
  meta,
  onSelectYear,
}: {
  readonly activePreset: PeriodPresetId | null;
  readonly meta: GiftCardAnalyticsMeta;
  readonly onSelectYear: () => void;
}) => (
  <div className="border-border flex flex-col items-center gap-3 border bg-white px-6 py-14 text-center">
    <p className="text-foreground font-serif text-xl italic">
      Aucun bon cadeau sur ces deux périodes
    </p>
    <p className="font-barlow text-muted-foreground max-w-md text-sm">
      {meta.totalValidCards > 0 &&
      meta.minDate !== null &&
      meta.maxDate !== null
        ? `Aucune vente enregistrée sur la fenêtre sélectionnée. Les ventes disponibles couvrent du ${formatFrenchDateFull(meta.minDate)} au ${formatFrenchDateFull(meta.maxDate)}.`
        : "Aucune vente de bon cadeau n'est encore enregistrée dans la base de données."}
    </p>
    {activePreset !== 'ytd' && meta.totalValidCards > 0 && (
      <Button variant="outline" size="lg" onClick={onSelectYear}>
        Voir toute l&apos;année
      </Button>
    )}
  </div>
);

const AnalyticsBody = ({
  activePreset,
  chartMode,
  data,
  hasError,
  isLoading,
  onChangeMode,
  onRetry,
  onSelectYear,
}: {
  readonly activePreset: PeriodPresetId | null;
  readonly chartMode: ChartMode;
  readonly data: GiftCardAnalyticsResponse | undefined;
  readonly hasError: boolean;
  readonly isLoading: boolean;
  readonly onChangeMode: (mode: ChartMode) => void;
  readonly onRetry: () => void;
  readonly onSelectYear: () => void;
}) => {
  if (hasError) {
    return (
      <div className="border-border border bg-white py-10 text-center">
        <p className="font-barlow text-destructive mb-4 text-sm">
          Erreur lors du chargement des statistiques de bons cadeaux.
        </p>
        <Button variant="outline" size="lg" onClick={onRetry}>
          Réessayer
        </Button>
      </div>
    );
  }

  if (isLoading && data === undefined) {
    return (
      <div className="border-border flex justify-center border bg-white py-20">
        <Spinner />
      </div>
    );
  }

  if (data === undefined) {
    return null;
  }

  if (data.current.count === 0 && data.comparison.count === 0) {
    return (
      <EmptyAnalyticsState
        activePreset={activePreset}
        meta={data.meta}
        onSelectYear={onSelectYear}
      />
    );
  }

  return (
    <>
      <KpiCards
        compareYearLabel={formatSeriesYearLabel(
          data.period.compareFrom,
          data.period.compareTo
        )}
        comparison={data.comparison}
        current={data.current}
        delta={data.delta}
      />

      <ComparisonChart
        daily={data.daily}
        mode={chartMode}
        onChangeMode={onChangeMode}
        period={data.period}
      />

      <CoffretBreakdown items={data.byCoffret} period={data.period} />

      <AnalyticsFootnote meta={data.meta} />
    </>
  );
};

export const GiftCardAnalyticsView = () => {
  const todayIso = useMemo(() => parisTodayIso(), []);

  const [range, setRange] = useState<DateRange>(() =>
    resolvePeriodPreset('mtd', todayIso)
  );

  const [compareYear, setCompareYear] = useState<number>(() =>
    defaultCompareYear(resolvePeriodPreset('mtd', todayIso).from)
  );

  const [chartMode, setChartMode] = useState<ChartMode>('cumulative');

  const queryParams = useMemo<GiftCardAnalyticsParams | null>(() => {
    if (!isValidAnalyticsRange(range.from, range.to)) {
      return null;
    }

    return {
      compareYear,
      from: range.from,
      to: range.to,
    };
  }, [compareYear, range.from, range.to]);

  const { data, isError, isLoading, isValidating, mutate } =
    useGiftCardAnalytics(queryParams);

  const activePreset = useMemo(
    () => detectActivePreset(range, todayIso),
    [range, todayIso]
  );

  const currentParisYear = yearOfIso(todayIso);

  const availableCompareYears = useMemo(
    () =>
      buildAvailableCompareYears(
        range.from,
        data?.meta.availableYears ?? [],
        compareYear,
        currentParisYear
      ),
    [compareYear, currentParisYear, data?.meta.availableYears, range.from]
  );

  const handleChangeRange = (next: DateRange) => {
    if (yearOfIso(next.from) !== yearOfIso(range.from)) {
      setCompareYear(defaultCompareYear(next.from));
    }

    setRange(next);
  };

  const handleSelectPreset = (presetId: PeriodPresetId) => {
    handleChangeRange(resolvePeriodPreset(presetId, todayIso));
  };

  return (
    <div className="flex flex-col gap-6">
      <PeriodFilterBar
        activePreset={activePreset}
        availableCompareYears={availableCompareYears}
        compareYear={compareYear}
        from={range.from}
        isValidating={isValidating && data !== undefined}
        onChangeCompareYear={setCompareYear}
        onChangeRange={handleChangeRange}
        onSelectPreset={handleSelectPreset}
        to={range.to}
      />

      <AnalyticsBody
        activePreset={activePreset}
        chartMode={chartMode}
        data={data}
        hasError={Boolean(isError)}
        isLoading={isLoading}
        onChangeMode={setChartMode}
        onRetry={() => {
          void mutate();
        }}
        onSelectYear={() => handleSelectPreset('ytd')}
      />
    </div>
  );
};
