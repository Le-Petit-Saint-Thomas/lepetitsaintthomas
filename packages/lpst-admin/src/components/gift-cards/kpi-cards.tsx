import type { GiftCardDelta, GiftCardPeriodTotals } from 'lpst-api-hooks/types';

import {
  formatEur,
  formatInt,
  formatSignedEur,
  formatSignedInt,
} from '@/lib/gift-card-analytics';

import { DeltaBadge } from './delta-badge';

interface KpiCardItem {
  readonly deltaPct: number | null;
  readonly label: string;
  readonly subtitle: string;
  readonly value: string;
}

interface KpiCardsProps {
  readonly compareYearLabel: string;
  readonly comparison: GiftCardPeriodTotals;
  readonly current: GiftCardPeriodTotals;
  readonly delta: GiftCardDelta;
}

export const KpiCards = ({
  compareYearLabel,
  comparison,
  current,
  delta,
}: KpiCardsProps) => {
  const cards: readonly KpiCardItem[] = [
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

  return (
    <section
      aria-label="Indicateurs clés"
      className="grid gap-4 md:grid-cols-3"
    >
      {cards.map((card) => (
        <div
          key={card.label}
          className="border-border flex flex-col justify-between border bg-white p-5"
        >
          <p className="font-barlow text-muted-foreground text-[11px] font-semibold tracking-[0.14em] uppercase">
            {card.label}
          </p>
          <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-barlow text-foreground text-3xl font-semibold tracking-tight tabular-nums">
              {card.value}
            </p>
            <DeltaBadge pct={card.deltaPct} />
          </div>
          <p className="font-barlow text-muted-foreground mt-2 text-xs tabular-nums">
            {card.subtitle}
          </p>
        </div>
      ))}
    </section>
  );
};
