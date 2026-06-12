"use client";

import { useEffect, useRef, useState } from "react";
import { DayPicker, type Matcher } from "react-day-picker";
import "react-day-picker/style.css";
import "./date-field.css";
import { Calendar as CalendarIcon, X } from "lucide-react";
import { cn } from "@/lib/utils";

// French formatters via Intl (no date-fns/dayjs dependency).
const capFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const dowFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "narrow" });
const valueFmt = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function DateField({
  value,
  onChange,
  placeholder = "Choisir une date",
  id,
  invalid,
  disabled,
  clearable,
}: {
  value?: Date;
  onChange: (date?: Date) => void;
  placeholder?: string;
  id?: string;
  invalid?: boolean;
  /** react-day-picker matcher(s) for non-selectable days. */
  disabled?: Matcher | Matcher[];
  clearable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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
            {value ? valueFmt.format(value) : placeholder}
          </span>
          <CalendarIcon className="size-4 shrink-0 text-foreground/40" />
        </button>
        {clearable && value && (
          <button
            type="button"
            aria-label="Effacer la date"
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
