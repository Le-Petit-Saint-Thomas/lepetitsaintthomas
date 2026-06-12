"use client";

import { useEffect, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";
import { Calendar as CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// French formatters (avoids a date-fns dependency; the project uses dayjs).
const capFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const dowFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short" });
const valueFmt = new Intl.DateTimeFormat("fr-FR", {
  weekday: "long",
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
}: {
  value?: Date;
  onChange: (date?: Date) => void;
  placeholder?: string;
  id?: string;
  invalid?: boolean;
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

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        id={id}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex h-11 w-full items-center justify-between border border-input bg-background px-3.5 font-barlow text-sm transition-colors outline-none",
          "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30",
          invalid && "border-destructive ring-2 ring-destructive/20",
          value ? "text-foreground" : "text-muted-foreground"
        )}
      >
        <span className="truncate">
          {value ? valueFmt.format(value) : placeholder}
        </span>
        <CalendarIcon className="size-4 shrink-0 text-foreground/50" />
      </button>

      {open && (
        <div
          className="absolute left-0 top-[calc(100%+6px)] z-50 border border-border bg-popover p-3 shadow-lg"
          style={
            {
              "--rdp-accent-color": "#cf6429",
              "--rdp-accent-background-color": "#f4efe9",
              "--rdp-today-color": "#cf6429",
            } as React.CSSProperties
          }
        >
          <DayPicker
            mode="single"
            selected={value}
            onSelect={(d) => {
              onChange(d);
              setOpen(false);
            }}
            disabled={[{ before: today }, { dayOfWeek: [1, 2] }]}
            startMonth={today}
            formatters={{
              formatCaption: (m) => capFmt.format(m),
              formatWeekdayName: (d) => dowFmt.format(d),
            }}
            className="[--rdp-font-family:var(--font-barlow)] [&_.rdp-day_button:hover]:bg-cream [&_button]:font-barlow"
          />
        </div>
      )}
    </div>
  );
}
