import * as DateTime from 'effect/DateTime';
import * as Option from 'effect/Option';
import * as Schema from 'effect/Schema';

export const AdminUserSchema = Schema.Struct({
  displayName: Schema.String,
  email: Schema.String,
  firstName: Schema.String,
  id: Schema.String,
  lastName: Schema.String,
  picture: Schema.NullOr(Schema.String),
});

export type AdminUser = typeof AdminUserSchema.Type;

export const MenuTypeSchema = Schema.Literals([
  'takeaway',
  'menu',
  'valentine_day',
  'christmas',
  'new_year_eve',
]);

export type MenuType = typeof MenuTypeSchema.Type;

export const MENU_TYPE_LABELS: Readonly<Record<MenuType, string>> = {
  christmas: 'Noël',
  menu: 'Menu',
  new_year_eve: 'Réveillon du Nouvel An',
  takeaway: 'À Emporter',
  valentine_day: 'Saint-Valentin',
};

export const MenuSchema = Schema.Struct({
  createdAt: Schema.NullOr(Schema.String),
  id: Schema.NullOr(Schema.String),
  isActive: Schema.Boolean,
  name: Schema.String,
  pdfUrl: Schema.NullOr(Schema.String),
  type: MenuTypeSchema,
  updatedAt: Schema.NullOr(Schema.String),
});

export type Menu = typeof MenuSchema.Type;

export const MenuListSchema = Schema.Array(MenuSchema);

export const AnnouncementSchema = Schema.Struct({
  content: Schema.String,
  createdAt: Schema.optional(Schema.String),
  id: Schema.NullOr(Schema.String),
  isActive: Schema.Boolean,
  title: Schema.String,
  updatedAt: Schema.optional(Schema.String),
});

export type Announcement = typeof AnnouncementSchema.Type;

export const BookingCategorySchema = Schema.Literals([
  'RESTAURANT',
  'WINEBAR',
  'CATERING',
]);

export type BookingCategory = typeof BookingCategorySchema.Type;

export const CATEGORY_LABELS: Readonly<Record<BookingCategory, string>> = {
  CATERING: 'Traiteur',
  RESTAURANT: 'Restaurant',
  WINEBAR: 'Bar à vins',
};

export const BookingSchema = Schema.Struct({
  arrivalDate: Schema.optional(Schema.String),
  category: BookingCategorySchema,
  comment: Schema.optional(Schema.String),
  createdAt: Schema.String,
  email: Schema.String,
  eventLocation: Schema.optional(Schema.String),
  firstName: Schema.String,
  id: Schema.String,
  lastName: Schema.String,
  phone: Schema.String,
  seats: Schema.optional(Schema.Finite),
  updatedAt: Schema.String,
});

export type Booking = typeof BookingSchema.Type;

export const BookingListResponseSchema = Schema.Struct({
  bookings: Schema.Array(BookingSchema),
  count: Schema.Finite,
  pageNumber: Schema.Finite,
  pageSize: Schema.Finite,
});

export type BookingListResponse = typeof BookingListResponseSchema.Type;

export const BlockedDateSchema = Schema.Struct({
  date: Schema.String,
  reason: Schema.NullOr(Schema.String),
});

export type BlockedDate = typeof BlockedDateSchema.Type;

export const BlockedDatesResponseSchema = Schema.Struct({
  blockedDates: Schema.Array(BlockedDateSchema),
});

export type BlockedDatesResponse = typeof BlockedDatesResponseSchema.Type;

export const BlockedPeriodSchema = Schema.Struct({
  dates: Schema.Array(Schema.String),
  from: Schema.String,
  reason: Schema.NullOr(Schema.String),
  to: Schema.String,
});

export type BlockedPeriod = typeof BlockedPeriodSchema.Type;

export interface GiftCardAnalyticsParams {
  /** Optional comparison year (defaults to the year preceding `from`). */
  readonly compareYear?: number;
  /** Inclusive start calendar day in `YYYY-MM-DD` (Europe/Paris). */
  readonly from: string;
  /** Inclusive end calendar day in `YYYY-MM-DD` (Europe/Paris). */
  readonly to: string;
}

export const GiftCardChartModeSchema = Schema.Literals([
  'cumulative',
  'volume',
  'count',
]);

export type GiftCardChartMode = typeof GiftCardChartModeSchema.Type;

export const GiftCardPresetIdSchema = Schema.Literals(['mtd', 'last30', 'ytd']);

export type GiftCardPresetId = typeof GiftCardPresetIdSchema.Type;

export const GiftCardPeriodTotalsSchema = Schema.Struct({
  averageCents: Schema.Finite,
  count: Schema.Finite,
  volumeCents: Schema.Finite,
});

export type GiftCardPeriodTotals = typeof GiftCardPeriodTotalsSchema.Type;

export const GiftCardDeltaSchema = Schema.Struct({
  averageDeltaCents: Schema.Finite,
  averageDeltaPct: Schema.NullOr(Schema.Finite),
  countDelta: Schema.Finite,
  countDeltaPct: Schema.NullOr(Schema.Finite),
  volumeDeltaCents: Schema.Finite,
  volumeDeltaPct: Schema.NullOr(Schema.Finite),
});

export type GiftCardDelta = typeof GiftCardDeltaSchema.Type;

export const GiftCardDailyPointSchema = Schema.Struct({
  compareCount: Schema.Finite,
  compareCumulativeCents: Schema.Finite,
  compareDate: Schema.NullOr(Schema.String),
  compareVolumeCents: Schema.Finite,
  currentCount: Schema.Finite,
  currentCumulativeCents: Schema.Finite,
  currentDate: Schema.String,
  currentVolumeCents: Schema.Finite,
  dayIndex: Schema.Finite,
  label: Schema.String,
});

export type GiftCardDailyPoint = typeof GiftCardDailyPointSchema.Type;

export const GiftCardCoffretComparisonSchema = Schema.Struct({
  coffretType: Schema.String,
  compareCount: Schema.Finite,
  compareVolumeCents: Schema.Finite,
  countDelta: Schema.Finite,
  currentCount: Schema.Finite,
  currentVolumeCents: Schema.Finite,
  volumeDeltaCents: Schema.Finite,
  volumeDeltaPct: Schema.NullOr(Schema.Finite),
});

export type GiftCardCoffretComparison =
  typeof GiftCardCoffretComparisonSchema.Type;

export const GiftCardAnalyticsPeriodSchema = Schema.Struct({
  compareFrom: Schema.String,
  compareTo: Schema.String,
  daysCount: Schema.Finite,
  from: Schema.String,
  to: Schema.String,
});

export type GiftCardAnalyticsPeriod = typeof GiftCardAnalyticsPeriodSchema.Type;

export const GiftCardAnalyticsMetaSchema = Schema.Struct({
  availableYears: Schema.Array(Schema.Finite),
  excludedInRange: Schema.Finite,
  maxDate: Schema.NullOr(Schema.String),
  minDate: Schema.NullOr(Schema.String),
  totalValidCards: Schema.Finite,
  unpricedInRange: Schema.Finite,
});

export type GiftCardAnalyticsMeta = typeof GiftCardAnalyticsMetaSchema.Type;

export const GiftCardAnalyticsResponseSchema = Schema.Struct({
  byCoffret: Schema.Array(GiftCardCoffretComparisonSchema),
  comparison: GiftCardPeriodTotalsSchema,
  current: GiftCardPeriodTotalsSchema,
  daily: Schema.Array(GiftCardDailyPointSchema),
  delta: GiftCardDeltaSchema,
  meta: GiftCardAnalyticsMetaSchema,
  period: GiftCardAnalyticsPeriodSchema,
});

export type GiftCardAnalyticsResponse =
  typeof GiftCardAnalyticsResponseSchema.Type;

export const PropertyIdSchema = Schema.Literals(['lpst', 'leclos']);

export type PropertyId = typeof PropertyIdSchema.Type;

export const PropertyStatusSchema = Schema.Literals(['live', 'coming_soon']);

export type PropertyStatus = typeof PropertyStatusSchema.Type;

export interface PropertyInfo {
  readonly id: PropertyId;
  readonly name: string;
  readonly shortName: string;
  readonly siteUrl: string;
  readonly status: PropertyStatus;
}

const DEFAULT_PROPERTY: PropertyInfo = {
  id: 'lpst',
  name: 'Le Petit Saint Thomas',
  shortName: 'Le Petit Saint Thomas',
  siteUrl: 'https://lepetitsaintthomas.com',
  status: 'live',
};

export const PROPERTIES: readonly PropertyInfo[] = [
  DEFAULT_PROPERTY,
  {
    id: 'leclos',
    name: 'Le Clos du Petit Saint Thomas',
    shortName: 'Le Clos',
    siteUrl: 'https://leclosdupetitsaintthomas.com',
    status: 'coming_soon',
  },
];

export const DEFAULT_PROPERTY_ID: PropertyId = 'lpst';

export const findProperty = (id: PropertyId): PropertyInfo =>
  PROPERTIES.find((entry) => entry.id === id) ?? DEFAULT_PROPERTY;

export const ToastToneSchema = Schema.Literals(['success', 'error', 'info']);

export type ToastTone = typeof ToastToneSchema.Type;

export const ToastItemSchema = Schema.Struct({
  id: Schema.String,
  message: Schema.String,
  tone: ToastToneSchema,
});

export type ToastItem = typeof ToastItemSchema.Type;

const MONTHS_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

const WEEKDAYS_FR = [
  'dimanche',
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
] as const;

const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

const daysInMonth = (year: number, month: number): number => {
  const table = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  return table[month - 1] ?? 30;
};

interface IsoDateParts {
  readonly day: number;
  readonly month: number;
  readonly year: number;
}

export const parseIsoDay = (iso: string): IsoDateParts | undefined => {
  const match = /^(?<y>\d{4})-(?<m>\d{2})-(?<d>\d{2})/u.exec(iso.trim());

  if (match?.groups === undefined) {
    return undefined;
  }

  const year = Number(match.groups['y']);
  const month = Number(match.groups['m']);
  const day = Number(match.groups['d']);

  if (
    !Number.isInteger(year) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month)
  ) {
    return undefined;
  }

  return { day, month, year };
};

const pad2 = (value: number): string => String(value).padStart(2, '0');

/** Pure Gregorian weekday calculation (Sakamoto's algorithm; 0 = Sunday). */
const weekdayOf = (year: number, month: number, day: number): number => {
  const offsets = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const adjustedYear = month < 3 ? year - 1 : year;
  const offset = offsets[month - 1] ?? 0;

  return (
    (adjustedYear +
      Math.floor(adjustedYear / 4) -
      Math.floor(adjustedYear / 100) +
      Math.floor(adjustedYear / 400) +
      offset +
      day) %
    7
  );
};

export const nextIsoDay = (iso: string): string | undefined => {
  const parts = parseIsoDay(iso);

  if (parts === undefined) {
    return undefined;
  }

  const maxDay = daysInMonth(parts.year, parts.month);

  if (parts.day < maxDay) {
    return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day + 1)}`;
  }

  if (parts.month < 12) {
    return `${parts.year}-${pad2(parts.month + 1)}-01`;
  }

  return `${parts.year + 1}-01-01`;
};

/** True when `nextIso` is exactly the calendar day after `prevIso`. */
export const isNextDay = (prevIso: string, nextIso: string): boolean =>
  nextIsoDay(prevIso) === nextIso;

/** Folds a date-sorted list of blocked days into maximal consecutive runs sharing a reason. */
export const groupIntoPeriods = (
  entries: readonly BlockedDate[]
): readonly BlockedPeriod[] => {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const periods: {
    dates: string[];
    from: string;
    reason: string | null;
    to: string;
  }[] = [];

  for (const item of sorted) {
    const last = periods.at(-1);

    if (
      last !== undefined &&
      last.reason === item.reason &&
      isNextDay(last.to, item.date)
    ) {
      last.to = item.date;
      last.dates.push(item.date);
    } else {
      periods.push({
        dates: [item.date],
        from: item.date,
        reason: item.reason,
        to: item.date,
      });
    }
  }

  return periods;
};

/** Formats an ISO calendar day (`YYYY-MM-DD`) in French: "samedi 15 août 2026". */
export const formatFrenchLongDay = (iso: string): string => {
  const parts = parseIsoDay(iso);

  if (parts === undefined) {
    return iso;
  }

  const weekday =
    WEEKDAYS_FR[weekdayOf(parts.year, parts.month, parts.day)] ?? '';
  const monthName = MONTHS_FR[parts.month - 1] ?? '';

  return `${weekday} ${parts.day} ${monthName} ${parts.year}`;
};

const PARIS_TIME_ZONE = DateTime.zoneMakeNamed('Europe/Paris');

const toParisParts = (dt: DateTime.DateTime): DateTime.DateTime.Parts =>
  Option.isSome(PARIS_TIME_ZONE)
    ? DateTime.toParts(DateTime.setZone(dt, PARIS_TIME_ZONE.value))
    : DateTime.toPartsUtc(dt);

/** Formats an ISO timestamp (`YYYY-MM-DDTHH:mm...`) in French (`Europe/Paris`) with optional time. */
export const formatFrenchDateTime = (
  iso: string | null | undefined,
  withTime = true
): string => {
  if (iso === undefined || iso === null || iso.trim().length === 0) {
    return '—';
  }

  const trimmed = iso.trim();

  if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) {
    const dayParts = parseIsoDay(trimmed);

    if (dayParts === undefined) {
      return iso;
    }

    const monthName = MONTHS_FR[dayParts.month - 1] ?? '';

    return `${dayParts.day} ${monthName} ${dayParts.year}`;
  }

  const parsed = DateTime.make(trimmed);

  if (Option.isNone(parsed)) {
    const dayParts = parseIsoDay(trimmed);

    if (dayParts === undefined) {
      return iso;
    }

    const monthName = MONTHS_FR[dayParts.month - 1] ?? '';

    return `${dayParts.day} ${monthName} ${dayParts.year}`;
  }

  const parts = toParisParts(parsed.value);
  const monthName = MONTHS_FR[parts.month - 1] ?? '';
  const base = `${parts.day} ${monthName} ${parts.year}`;

  if (!withTime) {
    return base;
  }

  return `${base} à ${pad2(parts.hour)}:${pad2(parts.minute)}`;
};

/**
 * Extracts the `YYYY-MM-DD` day in `Europe/Paris` from an ISO timestamp, or
 * returns plain calendar dates (`YYYY-MM-DD`) verbatim.
 */
export const isoDayOf = (iso: string | undefined): string | undefined => {
  if (iso === undefined) {
    return undefined;
  }

  const trimmed = iso.trim();

  if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed)) {
    const dayParts = parseIsoDay(trimmed);

    return dayParts === undefined
      ? undefined
      : `${dayParts.year}-${pad2(dayParts.month)}-${pad2(dayParts.day)}`;
  }

  const parsed = DateTime.make(trimmed);

  if (Option.isSome(parsed)) {
    const parts = toParisParts(parsed.value);

    return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
  }

  const parts = parseIsoDay(trimmed);

  if (parts === undefined) {
    return undefined;
  }

  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
};

/** Converts epoch milliseconds into an ISO `YYYY-MM-DD` date string (`Europe/Paris`). */
export const epochMillisToIsoDay = (millis: number): string => {
  const dt = DateTime.makeUnsafe(millis);
  const parts = toParisParts(dt);

  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
};
