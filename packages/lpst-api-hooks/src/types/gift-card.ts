export interface GiftCardAnalyticsParams {
  /** Inclusive start calendar day in `YYYY-MM-DD` (Europe/Paris). */
  from: string;
  /** Inclusive end calendar day in `YYYY-MM-DD` (Europe/Paris). */
  to: string;
  /** Optional comparison year (defaults to the year preceding `from`). */
  compareYear?: number;
}

export interface GiftCardPeriodTotals {
  count: number;
  volumeCents: number;
  averageCents: number;
}

export interface GiftCardDelta {
  countDelta: number;
  countDeltaPct: number | null;
  volumeDeltaCents: number;
  volumeDeltaPct: number | null;
  averageDeltaCents: number;
  averageDeltaPct: number | null;
}

export interface GiftCardDailyPoint {
  dayIndex: number;
  label: string;
  currentDate: string;
  compareDate: string | null;
  currentCount: number;
  currentVolumeCents: number;
  currentCumulativeCents: number;
  compareCount: number;
  compareVolumeCents: number;
  compareCumulativeCents: number;
}

export interface GiftCardCoffretComparison {
  coffretType: string;
  currentCount: number;
  currentVolumeCents: number;
  compareCount: number;
  compareVolumeCents: number;
  countDelta: number;
  volumeDeltaCents: number;
  volumeDeltaPct: number | null;
}

export interface GiftCardAnalyticsPeriod {
  from: string;
  to: string;
  compareFrom: string;
  compareTo: string;
  daysCount: number;
}

export interface GiftCardAnalyticsMeta {
  availableYears: number[];
  minDate: string | null;
  maxDate: string | null;
  totalValidCards: number;
  excludedInRange: number;
  unpricedInRange: number;
}

export interface GiftCardAnalyticsResponse {
  period: GiftCardAnalyticsPeriod;
  current: GiftCardPeriodTotals;
  comparison: GiftCardPeriodTotals;
  delta: GiftCardDelta;
  daily: GiftCardDailyPoint[];
  byCoffret: GiftCardCoffretComparison[];
  meta: GiftCardAnalyticsMeta;
}
