'use client';

import { Calendar as CalendarIcon, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';

import 'react-day-picker/style.css';
import './date-field.css';
import type { Matcher } from 'react-day-picker';

import { cn } from './utils';

const DayPicker = lazy(async () => {
  const { DayPicker: Calendar } = await import('react-day-picker');
  return { default: Calendar };
});

// Built-in strings, keyed by language. `locale` is a BCP-47 tag; the admin tree
// renders outside next-intl's provider so it relies on the "fr-FR" default,
// while the public booking form passes the active locale (see ReservationForm).
const STRINGS = {
  en: {
    clear: 'Clear date',
    loading: 'Loading calendar…',
    placeholder: 'Choose a date',
  },
  fr: {
    clear: 'Effacer la date',
    loading: 'Chargement du calendrier…',
    placeholder: 'Choisir une date',
  },
} as const;

export const DateField = ({
  value,
  onChange,
  placeholder,
  id,
  invalid,
  disabled,
  clearable,
  locale = 'fr-FR',
}: {
  value?: Date;
  onChange: (date?: Date) => void;
  placeholder?: string;
  id?: string;
  invalid?: boolean;
  /** react-day-picker matcher(s) for non-selectable days. */
  disabled?: Matcher | Matcher[];
  clearable?: boolean;
  /** BCP-47 tag driving Intl date formatting + the built-in strings. */
  locale?: string;
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const strings = locale.toLowerCase().startsWith('en')
    ? STRINGS.en
    : STRINGS.fr;

  // Intl formatters follow the active locale (no date-fns/dayjs dependency).
  const { capFmt, dowFmt, valueFmt } = useMemo(
    () => ({
      capFmt: new Intl.DateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
      }),
      dowFmt: new Intl.DateTimeFormat(locale, { weekday: 'narrow' }),
      valueFmt: new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    }),
    [locale]
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    const onDown = (e: MouseEvent) => {
      if (
        ref.current &&
        e.target instanceof Node &&
        !ref.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <div
        className={cn(
          'border-input bg-background flex h-11 w-full items-center border transition-colors',
          'focus-within:border-ring focus-within:ring-ring/30 focus-within:ring-2',
          invalid && 'border-destructive ring-destructive/20 ring-2'
        )}
      >
        <button
          type="button"
          id={id}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'font-barlow flex h-full flex-1 items-center justify-between gap-2 px-3.5 text-sm outline-none',
            value ? 'text-foreground' : 'text-muted-foreground'
          )}
        >
          <span className="truncate">
            {value
              ? valueFmt.format(value)
              : (placeholder ?? strings.placeholder)}
          </span>
          <CalendarIcon className="text-foreground/40 size-4 shrink-0" />
        </button>
        {clearable && value && (
          <button
            type="button"
            aria-label={strings.clear}
            onClick={() => onChange()}
            className="text-foreground/40 hover:text-foreground flex h-full items-center px-2 transition-colors"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="border-border bg-popover absolute top-[calc(100%+6px)] left-0 z-50 border p-3 shadow-[0_8px_30px_-12px_rgba(43,38,34,0.35)]">
          <Suspense
            fallback={
              <output className="font-barlow text-muted-foreground flex min-h-72 w-[280px] items-center justify-center text-sm">
                {strings.loading}
              </output>
            }
          >
            <DayPicker
              className="lpst-rdp"
              mode="single"
              selected={value}
              onSelect={(d) => {
                onChange(d);
                setOpen(false);
              }}
              disabled={disabled}
              formatters={{
                formatCaption: (m) => capFmt.format(m),
                formatWeekdayName: (d) => dowFmt.format(d),
              }}
            />
          </Suspense>
        </div>
      )}
    </div>
  );
};
