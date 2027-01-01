'use client';

import { Calendar as CalendarIcon, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DayPicker } from 'react-day-picker';

import 'react-day-picker/style.css';
import './date-field.css';
import type { DateRange, Matcher } from 'react-day-picker';

import { cn } from '../lib/utils';

export interface DateRangeValue {
  readonly from: Date;
  readonly to: Date;
}

export type DateRangeClickResult =
  | { readonly kind: 'draft'; readonly start: Date }
  | { readonly kind: 'commit'; readonly range: DateRangeValue }
  | { readonly kind: 'exceeded'; readonly maxDays: number };

const MS_PER_DAY = 86_400_000;

const utcDayNumber = (date: Date): number =>
  Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY;

const inclusiveDaysBetween = (start: Date, end: Date): number =>
  Math.abs(utcDayNumber(end) - utcDayNumber(start)) + 1;

const orderPair = (first: Date, second: Date): DateRangeValue =>
  utcDayNumber(second) < utcDayNumber(first)
    ? { from: second, to: first }
    : { from: first, to: second };

/**
 * Pure 2-click date-range state transition:
 * - 1st click starts a draft range at `triggerDate`.
 * - 2nd click auto-orders `[start, end]` (allowing backwards picks and
 *   double-clicking one day for a 1-day range) and enforces `maxDays`.
 */
export const resolveDateRangeClick = (
  draftStart: Date | null,
  triggerDate: Date,
  maxDays = 366
): DateRangeClickResult => {
  if (draftStart === null) {
    return { kind: 'draft', start: triggerDate };
  }

  const ordered = orderPair(draftStart, triggerDate);

  if (inclusiveDaysBetween(ordered.from, ordered.to) > maxDays) {
    return { kind: 'exceeded', maxDays };
  }

  return { kind: 'commit', range: ordered };
};

const STRINGS = {
  en: {
    dialogLabel: 'Choose a date range',
    maxDaysExceeded: (maxDays: number) =>
      `Maximum ${maxDays} days — choose a closer end date.`,
    pickEnd: (start: string) => `From ${start} — select the end date`,
    pickStart: 'Click a start date, then an end date',
  },
  fr: {
    dialogLabel: 'Choisir une période',
    maxDaysExceeded: (maxDays: number) =>
      `Maximum ${maxDays} jours — choisissez une date plus proche.`,
    pickEnd: (start: string) => `Du ${start} — sélectionnez la fin`,
    pickStart: 'Cliquez sur une date de début, puis de fin',
  },
} as const;

export const DateRangeField = ({
  value,
  onChange,
  label,
  id,
  disabled,
  maxDays = 366,
  locale = 'fr-FR',
  className,
}: {
  readonly value: DateRangeValue;
  readonly onChange: (range: DateRangeValue) => void;
  /** Optional formatted label for the trigger button. */
  readonly label?: string;
  readonly id?: string;
  /** react-day-picker matcher(s) for non-selectable days. */
  readonly disabled?: Matcher | Matcher[];
  /** Maximum inclusive calendar days allowed in a range. */
  readonly maxDays?: number;
  /** BCP-47 tag driving Intl date formatting + built-in strings. */
  readonly locale?: string;
  readonly className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState<Date | null>(null);
  const [hoveredDay, setHoveredDay] = useState<Date | null>(null);
  const [displayMonth, setDisplayMonth] = useState<Date>(() => value.to);
  const [warning, setWarning] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const strings = locale.toLowerCase().startsWith('en')
    ? STRINGS.en
    : STRINGS.fr;

  const { capFmt, dowFmt, shortDayFmt, fullShortFmt } = useMemo(
    () => ({
      capFmt: new Intl.DateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
      }),
      dowFmt: new Intl.DateTimeFormat(locale, { weekday: 'narrow' }),
      fullShortFmt: new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }),
      shortDayFmt: new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'short',
      }),
    }),
    [locale]
  );

  const closePopover = useCallback(() => {
    setOpen(false);
    setDraftStart(null);
    setHoveredDay(null);
    setWarning(null);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onDown = (event: PointerEvent) => {
      if (
        ref.current !== null &&
        event.target instanceof Node &&
        !ref.current.contains(event.target)
      ) {
        closePopover();
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closePopover();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [closePopover, open]);

  const handleToggle = () => {
    if (open) {
      closePopover();

      return;
    }

    setDisplayMonth(value.to);
    setDraftStart(null);
    setHoveredDay(null);
    setWarning(null);
    setOpen(true);
  };

  const handleSelectDay = (
    _selected: DateRange | undefined,
    triggerDate: Date
  ) => {
    const result = resolveDateRangeClick(draftStart, triggerDate, maxDays);

    switch (result.kind) {
      case 'draft': {
        setDraftStart(result.start);
        setHoveredDay(null);
        setWarning(null);

        break;
      }

      case 'exceeded': {
        setWarning(strings.maxDaysExceeded(result.maxDays));

        break;
      }

      case 'commit': {
        onChange(result.range);
        closePopover();
        triggerRef.current?.focus();

        break;
      }

      default: {
        const exhaustive: never = result;

        return exhaustive;
      }
    }
  };

  const selectedRange: DateRange = useMemo(() => {
    if (draftStart === null) {
      return { from: value.from, to: value.to };
    }

    if (hoveredDay !== null) {
      return orderPair(draftStart, hoveredDay);
    }

    return { from: draftStart, to: draftStart };
  }, [draftStart, hoveredDay, value.from, value.to]);

  const triggerLabel =
    label ??
    `${fullShortFmt.format(value.from)} – ${fullShortFmt.format(value.to)}`;

  return (
    <div className={cn('relative inline-block', className)} ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={handleToggle}
        className={cn(
          'border-input bg-background font-barlow text-foreground hover:border-primary/60 focus-visible:border-ring focus-visible:ring-ring/30 inline-flex h-9 items-center gap-2 border px-3 text-xs font-medium tabular-nums transition-colors outline-none focus-visible:ring-2',
          open && 'border-primary'
        )}
      >
        <CalendarIcon
          aria-hidden="true"
          className="text-primary/80 size-3.5 shrink-0"
        />
        <span className="whitespace-nowrap">{triggerLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            'text-foreground/45 size-3.5 shrink-0 transition-transform',
            open && 'rotate-180'
          )}
        />
      </button>

      {open && (
        <dialog
          open
          aria-label={strings.dialogLabel}
          className="border-border bg-popover text-popover-foreground absolute top-[calc(100%+6px)] right-auto left-0 z-50 m-0 w-max max-w-[calc(100vw-2.5rem)] overflow-x-auto border p-3 shadow-[0_8px_30px_-12px_rgba(43,38,34,0.35)]"
        >
          <p className="font-barlow text-muted-foreground border-border/60 mb-2 border-b pb-2 text-xs">
            {draftStart === null
              ? strings.pickStart
              : strings.pickEnd(shortDayFmt.format(draftStart))}
          </p>

          <DayPicker
            className="lpst-rdp"
            mode="range"
            weekStartsOn={1}
            month={displayMonth}
            onMonthChange={setDisplayMonth}
            selected={selectedRange}
            onSelect={handleSelectDay}
            onDayMouseEnter={(day) => {
              if (draftStart !== null) {
                setHoveredDay(day);
              }
            }}
            onDayMouseLeave={() => {
              if (draftStart !== null) {
                setHoveredDay(null);
              }
            }}
            disabled={disabled}
            formatters={{
              formatCaption: (monthDate) => capFmt.format(monthDate),
              formatWeekdayName: (weekdayDate) => dowFmt.format(weekdayDate),
            }}
          />

          {warning !== null && (
            <p
              role="alert"
              className="font-barlow text-destructive mt-2 max-w-[266px] text-xs"
            >
              {warning}
            </p>
          )}
        </dialog>
      )}
    </div>
  );
};
