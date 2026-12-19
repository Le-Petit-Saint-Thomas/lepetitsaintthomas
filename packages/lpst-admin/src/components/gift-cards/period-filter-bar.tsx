'use client';

import { DateRangeField } from 'lpst-ui/components/date-range-field';
import type { DateRangeValue } from 'lpst-ui/components/date-range-field';
import { ChevronDown } from 'lucide-react';
import { useMemo } from 'react';

import {
  formatPeriodRangeLabel,
  isoToLocalDate,
  localDateToIso,
  MAX_ANALYTICS_RANGE_DAYS,
  PERIOD_PRESETS,
} from '@/lib/gift-card-analytics';
import type { DateRange, PeriodPresetId } from '@/lib/gift-card-analytics';

interface PeriodFilterBarProps {
  readonly activePreset: PeriodPresetId | null;
  readonly availableCompareYears: readonly number[];
  readonly compareYear: number;
  readonly from: string;
  readonly isValidating: boolean;
  readonly onChangeCompareYear: (year: number) => void;
  readonly onChangeRange: (range: DateRange) => void;
  readonly onSelectPreset: (presetId: PeriodPresetId) => void;
  readonly to: string;
}

const CompareYearControl = ({
  availableCompareYears,
  compareYear,
  onChangeCompareYear,
}: {
  readonly availableCompareYears: readonly number[];
  readonly compareYear: number;
  readonly onChangeCompareYear: (year: number) => void;
}) => {
  const handleSelectChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const parsed = Number(event.target.value);

    if (Number.isInteger(parsed)) {
      onChangeCompareYear(parsed);
    }
  };

  return (
    <div className="border-input bg-background font-barlow hover:border-primary/60 focus-within:border-ring focus-within:ring-ring/30 relative inline-flex h-9 items-center border transition-colors focus-within:ring-2">
      <span
        aria-hidden="true"
        className="text-muted-foreground pointer-events-none absolute left-3 text-xs font-normal select-none"
      >
        vs
      </span>
      <select
        id="gift-card-compare-year"
        aria-label="Année de comparaison"
        value={compareYear}
        onChange={handleSelectChange}
        className="text-foreground h-full cursor-pointer appearance-none border-0 bg-transparent pr-7 pl-7.5 text-xs font-semibold tabular-nums outline-none"
      >
        {availableCompareYears.map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="text-foreground/45 pointer-events-none absolute right-2.5 size-3.5 shrink-0"
      />
    </div>
  );
};

export const PeriodFilterBar = ({
  activePreset,
  availableCompareYears,
  compareYear,
  from,
  isValidating,
  onChangeCompareYear,
  onChangeRange,
  onSelectPreset,
  to,
}: PeriodFilterBarProps) => {
  const rangeValue = useMemo<DateRangeValue>(
    () => ({
      from: isoToLocalDate(from),
      to: isoToLocalDate(to),
    }),
    [from, to]
  );

  const rangeLabel = useMemo(
    () => formatPeriodRangeLabel(from, to),
    [from, to]
  );

  const handleRangeChange = (next: DateRangeValue) => {
    onChangeRange({
      from: localDateToIso(next.from),
      to: localDateToIso(next.to),
    });
  };

  return (
    <section
      aria-label="Filtres de période et comparaison"
      className="border-border flex flex-wrap items-center justify-between gap-3 border bg-white px-4 py-3"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {PERIOD_PRESETS.map((preset) => {
            const isActive = activePreset === preset.id;

            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectPreset(preset.id)}
                className={`font-barlow inline-flex h-9 items-center border px-3 text-xs font-semibold tracking-[0.06em] uppercase transition-colors ${
                  isActive
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-cream/60 text-foreground/70 hover:border-primary/50 hover:text-foreground'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <span
          aria-hidden="true"
          className="bg-border hidden h-5 w-px sm:inline-block"
        />

        <div className="flex flex-wrap items-center gap-2">
          <DateRangeField
            id="gift-card-date-range"
            value={rangeValue}
            label={rangeLabel}
            maxDays={MAX_ANALYTICS_RANGE_DAYS}
            onChange={handleRangeChange}
          />
          <CompareYearControl
            availableCompareYears={availableCompareYears}
            compareYear={compareYear}
            onChangeCompareYear={onChangeCompareYear}
          />
        </div>
      </div>

      {isValidating && (
        <span className="font-barlow text-primary text-xs font-medium">
          Actualisation…
        </span>
      )}
    </section>
  );
};
