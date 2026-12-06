'use client';

import {
  useBlockedDates,
  blockDates,
  unblockDate,
  toIsoDay,
  fromIsoDay,
} from 'lpst-api-hooks/blocked-dates';
import type { BlockedDate } from 'lpst-api-hooks/types';
import { Button } from 'lpst-ui/components/button';
import { ConfirmDialog } from 'lpst-ui/components/confirm-dialog';
import { DateField } from 'lpst-ui/components/date-field';
import { Input } from 'lpst-ui/components/input';
import { Label } from 'lpst-ui/components/label';
import { Spinner } from 'lpst-ui/components/spinner';
import { CalendarOff, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { AdminGuard } from '@/components/admin-guard';
import { AdminPage } from '@/components/admin-page';
import { runSettledAction } from '@/lib/async-action';

/** Midnight today — pickers only offer future days (blocking a past day is pointless). */
const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);

  return d;
};

const fmtLong = (iso: string) =>
  fromIsoDay(iso).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    weekday: 'long',
    year: 'numeric',
  });

/** A maximal run of consecutive blocked days that share the same reason. */
interface BlockedPeriod {
  from: string;
  to: string;
  dates: string[];
  reason: string | null;
}

/** True when `nextIso` is exactly the calendar day after `prevIso`. */
const isNextDay = (prevIso: string, nextIso: string) => {
  const d = fromIsoDay(prevIso);
  d.setDate(d.getDate() + 1);

  return toIsoDay(d) === nextIso;
};

/**
 * Fold a date-sorted list of blocked days into periods: consecutive calendar
 * days sharing the same reason merge into one entry (a lone day is a period of
 * one). Days with different reasons stay separate even when adjacent.
 */
const groupIntoPeriods = (sorted: BlockedDate[]): BlockedPeriod[] => {
  const periods: BlockedPeriod[] = [];

  for (const b of sorted) {
    const last = periods.at(-1);

    if (last && last.reason === b.reason && isNextDay(last.to, b.date)) {
      last.to = b.date;
      last.dates.push(b.date);
    } else {
      periods.push({
        dates: [b.date],
        from: b.date,
        reason: b.reason,
        to: b.date,
      });
    }
  }

  return periods;
};

const unblockDescription = (period: BlockedPeriod | null) => {
  if (!period) {
    return;
  }

  if (period.dates.length > 1) {
    return `La période du ${fmtLong(period.from)} au ${fmtLong(period.to)} (${period.dates.length} jours) redeviendra réservable sur le site.`;
  }

  return `Le ${fmtLong(period.from)} redeviendra réservable sur le site.`;
};

const BlockedPeriodsList = ({
  isError,
  isLoading,
  periods,
  onRetry,
  onUnblock,
}: {
  isError: boolean;
  isLoading: boolean;
  periods: BlockedPeriod[];
  onRetry: () => void;
  onUnblock: (period: BlockedPeriod) => void;
}) => {
  if (isError) {
    return (
      <div className="py-10 text-center">
        <p className="font-barlow text-destructive mb-4 text-sm">
          Erreur lors du chargement des dates bloquées
        </p>
        <Button variant="outline" size="lg" onClick={onRetry}>
          Réessayer
        </Button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (periods.length === 0) {
    return (
      <p className="font-barlow text-foreground/50 py-10 text-center text-sm">
        Aucune date bloquée sur cette période.
      </p>
    );
  }

  return (
    <ul className="border-border border bg-white">
      {periods.map((p) => {
        const isPeriod = p.dates.length > 1;

        return (
          <li
            key={p.from}
            className="border-border/60 flex items-center justify-between gap-4 border-b px-4 py-3 last:border-0"
          >
            <div className="min-w-0">
              <p className="font-barlow text-foreground text-sm capitalize">
                {isPeriod
                  ? `Du ${fmtLong(p.from)} au ${fmtLong(p.to)}`
                  : fmtLong(p.from)}
              </p>
              {(isPeriod || p.reason) && (
                <p className="font-barlow text-foreground/50 truncate text-xs">
                  {isPeriod && `${p.dates.length} jours`}
                  {isPeriod && p.reason && ' · '}
                  {p.reason}
                </p>
              )}
            </div>
            <Button
              variant="destructive"
              size="lg"
              onClick={() => onUnblock(p)}
            >
              <Trash2 className="size-4" />
              {isPeriod ? 'Débloquer la période' : 'Débloquer'}
            </Button>
          </li>
        );
      })}
    </ul>
  );
};

const AvailabilityContent = () => {
  const today = useMemo(() => startOfToday(), []);

  // List is filtered to an upcoming range; defaults to "from today onwards".
  const [filterFrom, setFilterFrom] = useState<Date | undefined>(today);
  const [filterTo, setFilterTo] = useState<Date | undefined>();

  const { blockedDates, isLoading, isError, mutate } = useBlockedDates(
    filterFrom ? toIsoDay(filterFrom) : undefined,
    filterTo ? toIsoDay(filterTo) : undefined
  );

  // Block a single day.
  const [singleDate, setSingleDate] = useState<Date | undefined>();
  const [singleReason, setSingleReason] = useState('');
  const [blockingSingle, setBlockingSingle] = useState(false);

  // Block a range (holiday period).
  const [rangeFrom, setRangeFrom] = useState<Date | undefined>();
  const [rangeTo, setRangeTo] = useState<Date | undefined>();
  const [rangeReason, setRangeReason] = useState('');
  const [blockingRange, setBlockingRange] = useState(false);

  // Unblock confirmation — a single day is just a one-day period.
  const [toUnblock, setToUnblock] = useState<BlockedPeriod | null>(null);
  const [unblocking, setUnblocking] = useState(false);

  const sorted = useMemo(
    () => blockedDates.toSorted((a, b) => a.date.localeCompare(b.date)),
    [blockedDates]
  );

  const periods = useMemo(() => groupIntoPeriods(sorted), [sorted]);

  const handleBlockSingle = async () => {
    if (!singleDate) {
      toast.error('Veuillez choisir une date');

      return;
    }

    setBlockingSingle(true);
    await runSettledAction(
      async () => {
        try {
          await blockDates({
            date: toIsoDay(singleDate),
            reason: singleReason.trim() || undefined,
          });
          await mutate();
          toast.success('Date bloquée');
          setSingleDate(undefined);
          setSingleReason('');
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : 'Erreur lors du blocage'
          );
        }
      },
      () => {
        setBlockingSingle(false);
      }
    );
  };

  const handleBlockRange = async () => {
    if (!rangeFrom || !rangeTo) {
      toast.error('Veuillez choisir une date de début et de fin');

      return;
    }

    if (rangeFrom > rangeTo) {
      toast.error('La date de début doit précéder la date de fin');

      return;
    }

    setBlockingRange(true);
    await runSettledAction(
      async () => {
        try {
          const result = await blockDates({
            from: toIsoDay(rangeFrom),
            reason: rangeReason.trim() || undefined,
            to: toIsoDay(rangeTo),
          });

          await mutate();
          const count = result?.dates?.length ?? 0;
          toast.success(
            count > 0
              ? `${count} date${count > 1 ? 's' : ''} bloquée${count > 1 ? 's' : ''}`
              : 'Période bloquée'
          );
          setRangeFrom(undefined);
          setRangeTo(undefined);
          setRangeReason('');
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : 'Erreur lors du blocage'
          );
        }
      },
      () => {
        setBlockingRange(false);
      }
    );
  };

  const handleUnblock = async () => {
    if (!toUnblock) {
      return;
    }

    const isPeriod = toUnblock.dates.length > 1;
    setUnblocking(true);
    await runSettledAction(
      async () => {
        try {
          // No range-delete endpoint — issue one DELETE per day in the run.
          await Promise.all(toUnblock.dates.map((iso) => unblockDate(iso)));
          toast.success(isPeriod ? 'Période débloquée' : 'Date débloquée');
          setToUnblock(null);
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : 'Erreur lors du déblocage'
          );
        }
      },
      async () => {
        // Refresh so the list reflects whatever actually got removed, even on
        // partial failure.
        await mutate();
        setUnblocking(false);
      }
    );
  };

  return (
    <AdminPage
      title="Disponibilités"
      description="Bloquez les jours de fermeture exceptionnelle (jours fériés, vacances) : ils n'apparaîtront plus sur le calendrier de réservation."
      maxWidth="max-w-4xl"
    >
      <div className="flex flex-col gap-8">
        {/* Block forms */}
        <div className="grid gap-5 md:grid-cols-2">
          {/* Single day */}
          <div className="border-border flex flex-col gap-4 border bg-white p-5">
            <h2 className="text-foreground font-serif text-xl italic">
              Bloquer une date
            </h2>
            <div className="flex flex-col gap-2">
              <Label htmlFor="single-date">Jour</Label>
              <DateField
                id="single-date"
                value={singleDate}
                onChange={setSingleDate}
                placeholder="Choisir un jour"
                disabled={{ before: today }}
                clearable
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="single-reason">Motif (facultatif)</Label>
              <Input
                id="single-reason"
                value={singleReason}
                onChange={(e) => setSingleReason(e.target.value)}
                maxLength={255}
                placeholder="Ex : Jour férié"
              />
            </div>
            <div>
              <Button
                size="lg"
                onClick={handleBlockSingle}
                disabled={blockingSingle}
              >
                <CalendarOff className="size-4" />
                {blockingSingle ? 'Blocage…' : 'Bloquer'}
              </Button>
            </div>
          </div>

          {/* Range */}
          <div className="border-border flex flex-col gap-4 border bg-white p-5">
            <h2 className="text-foreground font-serif text-xl italic">
              Bloquer une période
            </h2>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex flex-1 flex-col gap-2">
                <Label htmlFor="range-from">Du</Label>
                <DateField
                  id="range-from"
                  value={rangeFrom}
                  onChange={setRangeFrom}
                  placeholder="Début"
                  disabled={{ before: today }}
                  clearable
                />
              </div>
              <div className="flex flex-1 flex-col gap-2">
                <Label htmlFor="range-to">Au</Label>
                <DateField
                  id="range-to"
                  value={rangeTo}
                  onChange={setRangeTo}
                  placeholder="Fin"
                  disabled={{ before: rangeFrom ?? today }}
                  clearable
                />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="range-reason">Motif (facultatif)</Label>
              <Input
                id="range-reason"
                value={rangeReason}
                onChange={(e) => setRangeReason(e.target.value)}
                maxLength={255}
                placeholder="Ex : Congés annuels"
              />
            </div>
            <div>
              <Button
                size="lg"
                onClick={handleBlockRange}
                disabled={blockingRange}
              >
                <CalendarOff className="size-4" />
                {blockingRange ? 'Blocage…' : 'Bloquer la période'}
              </Button>
            </div>
          </div>
        </div>

        {/* Blocked list */}
        <div className="flex flex-col gap-4">
          <div className="border-border flex flex-wrap items-end justify-between gap-4 border-b pb-4">
            <h2 className="text-foreground font-serif text-2xl italic">
              Dates bloquées
            </h2>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex w-48 flex-col gap-1.5">
                <Label htmlFor="filter-from">À partir du</Label>
                <DateField
                  id="filter-from"
                  value={filterFrom}
                  onChange={setFilterFrom}
                  placeholder="Toutes"
                  clearable
                />
              </div>
              <div className="flex w-48 flex-col gap-1.5">
                <Label htmlFor="filter-to">Jusqu&apos;au</Label>
                <DateField
                  id="filter-to"
                  value={filterTo}
                  onChange={setFilterTo}
                  placeholder="—"
                  clearable
                />
              </div>
            </div>
          </div>

          <BlockedPeriodsList
            isError={Boolean(isError)}
            isLoading={isLoading}
            periods={periods}
            onRetry={() => mutate()}
            onUnblock={setToUnblock}
          />
        </div>
      </div>

      <ConfirmDialog
        open={toUnblock !== null}
        title={
          toUnblock && toUnblock.dates.length > 1
            ? 'Débloquer la période ?'
            : 'Débloquer cette date ?'
        }
        description={unblockDescription(toUnblock)}
        confirmLabel={
          toUnblock && toUnblock.dates.length > 1
            ? 'Débloquer la période'
            : 'Débloquer'
        }
        danger
        loading={unblocking}
        onConfirm={handleUnblock}
        onCancel={() => setToUnblock(null)}
      />
    </AdminPage>
  );
};

const AvailabilityPage = () => (
  <AdminGuard>
    <AvailabilityContent />
  </AdminGuard>
);

export default AvailabilityPage;
