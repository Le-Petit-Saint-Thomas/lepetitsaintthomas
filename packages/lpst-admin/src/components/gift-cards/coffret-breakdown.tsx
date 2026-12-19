import type {
  GiftCardAnalyticsPeriod,
  GiftCardCoffretComparison,
} from 'lpst-api-hooks/types';

import {
  computeBarWidthPct,
  formatCardCount,
  formatEur,
  formatPeriodRangeLabel,
  formatSeriesYearLabel,
  formatSignedCardDelta,
  formatSignedEur,
} from '@/lib/gift-card-analytics';

import { DeltaBadge } from './delta-badge';

interface CoffretBreakdownProps {
  readonly items: readonly GiftCardCoffretComparison[];
  readonly period: GiftCardAnalyticsPeriod;
}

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

export const CoffretBreakdown = ({ items, period }: CoffretBreakdownProps) => {
  const currentLabel = formatSeriesYearLabel(period.from, period.to);

  const compareLabel = formatSeriesYearLabel(
    period.compareFrom,
    period.compareTo
  );

  const maxVolume = maxCoffretVolumeCents(items);

  return (
    <section
      aria-label="Répartition par coffret"
      className="border-border border bg-white p-5 md:p-6"
    >
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="text-foreground font-serif text-xl italic">
            Répartition par coffret
          </h2>
          <p className="font-barlow text-muted-foreground mt-0.5 text-xs">
            {formatPeriodRangeLabel(period.from, period.to)} : {compareLabel} vs{' '}
            {currentLabel}
          </p>
        </div>

        <div className="font-barlow text-muted-foreground flex items-center gap-4 text-xs">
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
      </div>

      {items.length === 0 ? (
        <p className="font-barlow text-muted-foreground py-6 text-center text-sm">
          Aucun coffret vendu sur ces deux périodes.
        </p>
      ) : (
        <div className="divide-border/60 flex flex-col divide-y">
          {items.map((item) => {
            const compareWidth = computeBarWidthPct(
              item.compareVolumeCents,
              maxVolume
            );

            const currentWidth = computeBarWidthPct(
              item.currentVolumeCents,
              maxVolume
            );

            return (
              <div
                key={item.coffretType}
                className="flex flex-col gap-2.5 py-4 first:pt-0 last:pb-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-barlow text-foreground text-sm font-semibold">
                    {item.coffretType}
                  </h3>
                  <div className="font-barlow text-muted-foreground flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
                    <span>{formatSignedCardDelta(item.countDelta)}</span>
                    <span className="text-foreground font-medium">
                      {formatSignedEur(item.volumeDeltaCents)}
                    </span>
                    <DeltaBadge pct={item.volumeDeltaPct} />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-3">
                    <span className="font-barlow text-muted-foreground w-12 shrink-0 text-[11px] tabular-nums">
                      {compareLabel}
                    </span>
                    <div className="bg-cream h-2.5 flex-1 overflow-hidden">
                      <div
                        className="bg-sage/75 h-full transition-[width] duration-300"
                        style={{ width: `${compareWidth.toFixed(1)}%` }}
                      />
                    </div>
                    <span className="font-barlow text-muted-foreground w-36 shrink-0 text-right text-xs tabular-nums">
                      {formatCardCount(item.compareCount)} ·{' '}
                      {formatEur(item.compareVolumeCents)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-barlow text-foreground w-12 shrink-0 text-[11px] font-semibold tabular-nums">
                      {currentLabel}
                    </span>
                    <div className="bg-cream h-2.5 flex-1 overflow-hidden">
                      <div
                        className="bg-primary h-full transition-[width] duration-300"
                        style={{ width: `${currentWidth.toFixed(1)}%` }}
                      />
                    </div>
                    <span className="font-barlow text-foreground w-36 shrink-0 text-right text-xs font-semibold tabular-nums">
                      {formatCardCount(item.currentCount)} ·{' '}
                      {formatEur(item.currentVolumeCents)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
