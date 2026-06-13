"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DayPicker, type Matcher } from "react-day-picker";
import "react-day-picker/style.css";
import "./date-field.css";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";

// Built-in strings, keyed by language. `locale` is a BCP-47 tag; the admin tree
// renders outside next-intl's provider so it relies on the "fr-FR" default,
// while the public booking form passes the active locale (see ReservationForm).
const STRINGS = {
  fr: { placeholder: "Choisir une date", clear: "Effacer la date" },
  en: { placeholder: "Choose a date", clear: "Clear date" },
} as const;

export function DateField({
  value,
  onChange,
  placeholder,
  id,
  invalid,
  disabled,
  clearable,
  locale = "fr-FR",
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
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const strings = locale.toLowerCase().startsWith("en") ? STRINGS.en : STRINGS.fr;

  // Intl formatters follow the active locale (no date-fns/dayjs dependency).
  const { capFmt, dowFmt, valueFmt } = useMemo(
    () => ({
      capFmt: new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }),
      dowFmt: new Intl.DateTimeFormat(locale, { weekday: "narrow" }),
      valueFmt: new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    }),
    [locale],
  );

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <div
        className={cn(
          "flex h-11 w-full items-center border border-input bg-background transition-colors",
          "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30",
          invalid && "border-destructive ring-2 ring-destructive/20"
        )}
      >
        <button
          type="button"
          id={id}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "flex h-full flex-1 items-center justify-between gap-2 px-3.5 font-barlow text-sm outline-none",
            value ? "text-foreground" : "text-muted-foreground"
          )}
        >
          <span className="truncate">
            {value ? valueFmt.format(value) : (placeholder ?? strings.placeholder)}
          </span>
          <CalendarIcon className="size-4 shrink-0 text-foreground/40" />
        </button>
        {clearable && value && (
          <button
            type="button"
            aria-label={strings.clear}
            onClick={() => onChange(undefined)}
            className="flex h-full items-center px-2 text-foreground/40 transition-colors hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute left-0 top-[calc(100%+6px)] z-50 border border-border bg-popover p-3 shadow-[0_8px_30px_-12px_rgba(43,38,34,0.35)]">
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
        </div>
      )}
    </div>
  );
}
