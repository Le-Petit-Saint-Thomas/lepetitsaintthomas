import { formatSignedPercent, getDeltaTone } from '@/lib/gift-card-analytics';
import type { DeltaTone } from '@/lib/gift-card-analytics';

const TONE_CLASSES: Readonly<Record<DeltaTone, string>> = {
  negative: 'border-destructive/30 bg-destructive/10 text-destructive',
  neutral: 'border-border bg-cream text-muted-foreground',
  positive: 'border-sage/35 bg-sage/15 text-[#3f5735]',
};

/** Signed YoY percentage badge styled in the editorial brand palette. */
export const DeltaBadge = ({ pct }: { readonly pct: number | null }) => {
  const tone = getDeltaTone(pct);

  return (
    <span
      className={`font-barlow inline-flex shrink-0 items-center border px-2 py-0.5 text-xs font-semibold tabular-nums ${TONE_CLASSES[tone]}`}
    >
      {formatSignedPercent(pct)}
    </span>
  );
};
