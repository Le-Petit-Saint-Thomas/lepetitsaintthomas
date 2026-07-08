"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarOff, Trash2 } from "lucide-react";
import {
  useBlockedDates,
  blockDates,
  unblockDate,
  toIsoDay,
  fromIsoDay,
} from "@lpst/api-hooks/blocked-dates";
import type { BlockedDate } from "@lpst/api-hooks/types";
import { AdminGuard } from "@/components/AdminGuard";
import { AdminPage } from "@/components/AdminPage";
import { Button } from "@lpst/shared-ui/button";
import { Input } from "@lpst/shared-ui/input";
import { Label } from "@lpst/shared-ui/label";
import { DateField } from "@lpst/shared-ui/date-field";
import { Spinner } from "@lpst/shared-ui/spinner";
import { ConfirmDialog } from "@lpst/shared-ui/confirm-dialog";

/** Midnight today — pickers only offer future days (blocking a past day is pointless). */
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

const fmtLong = (iso: string) =>
  fromIsoDay(iso).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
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
function groupIntoPeriods(sorted: BlockedDate[]): BlockedPeriod[] {
  const periods: BlockedPeriod[] = [];
  for (const b of sorted) {
    const last = periods[periods.length - 1];
    if (last && last.reason === b.reason && isNextDay(last.to, b.date)) {
      last.to = b.date;
      last.dates.push(b.date);
    } else {
      periods.push({ from: b.date, to: b.date, dates: [b.date], reason: b.reason });
    }
  }
  return periods;
}

function AvailabilityContent() {
  const today = useMemo(() => startOfToday(), []);

  // List is filtered to an upcoming range; defaults to "from today onwards".
  const [filterFrom, setFilterFrom] = useState<Date | undefined>(today);
  const [filterTo, setFilterTo] = useState<Date | undefined>();
  const { blockedDates, isLoading, isError, mutate } = useBlockedDates(
    filterFrom ? toIsoDay(filterFrom) : undefined,
    filterTo ? toIsoDay(filterTo) : undefined,
  );

  // Block a single day.
  const [singleDate, setSingleDate] = useState<Date | undefined>();
  const [singleReason, setSingleReason] = useState("");
  const [blockingSingle, setBlockingSingle] = useState(false);

  // Block a range (holiday period).
  const [rangeFrom, setRangeFrom] = useState<Date | undefined>();
  const [rangeTo, setRangeTo] = useState<Date | undefined>();
  const [rangeReason, setRangeReason] = useState("");
  const [blockingRange, setBlockingRange] = useState(false);

  // Unblock confirmation — a single day is just a one-day period.
  const [toUnblock, setToUnblock] = useState<BlockedPeriod | null>(null);
  const [unblocking, setUnblocking] = useState(false);

  const sorted = useMemo(
    () => [...blockedDates].sort((a, b) => a.date.localeCompare(b.date)),
    [blockedDates],
  );

  const periods = useMemo(() => groupIntoPeriods(sorted), [sorted]);

  const handleBlockSingle = async () => {
    if (!singleDate) {
      toast.error("Veuillez choisir une date");
      return;
    }
    setBlockingSingle(true);
    try {
      await blockDates({
        date: toIsoDay(singleDate),
        reason: singleReason.trim() || undefined,
      });
      await mutate();
      toast.success("Date bloquée");
      setSingleDate(undefined);
      setSingleReason("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erreur lors du blocage",
      );
    } finally {
      setBlockingSingle(false);
    }
  };

  const handleBlockRange = async () => {
    if (!rangeFrom || !rangeTo) {
      toast.error("Veuillez choisir une date de début et de fin");
      return;
    }
    if (rangeFrom > rangeTo) {
      toast.error("La date de début doit précéder la date de fin");
      return;
    }
    setBlockingRange(true);
    try {
      const result = await blockDates({
        from: toIsoDay(rangeFrom),
        to: toIsoDay(rangeTo),
        reason: rangeReason.trim() || undefined,
      });
      await mutate();
      const count = result?.dates?.length ?? 0;
      toast.success(
        count > 0 ? `${count} date${count > 1 ? "s" : ""} bloquée${count > 1 ? "s" : ""}` : "Période bloquée",
      );
      setRangeFrom(undefined);
      setRangeTo(undefined);
      setRangeReason("");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erreur lors du blocage",
      );
    } finally {
      setBlockingRange(false);
    }
  };

  const handleUnblock = async () => {
    if (!toUnblock) return;
    const isPeriod = toUnblock.dates.length > 1;
    setUnblocking(true);
    try {
      // No range-delete endpoint — issue one DELETE per day in the run.
      await Promise.all(toUnblock.dates.map((iso) => unblockDate(iso)));
      toast.success(isPeriod ? "Période débloquée" : "Date débloquée");
      setToUnblock(null);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erreur lors du déblocage",
      );
    } finally {
      // Refresh so the list reflects whatever actually got removed, even on
      // partial failure.
      await mutate();
      setUnblocking(false);
    }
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
          <div className="flex flex-col gap-4 border border-border bg-white p-5">
            <h2 className="font-serif text-xl italic text-foreground">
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
              <Button size="lg" onClick={handleBlockSingle} disabled={blockingSingle}>
                <CalendarOff className="size-4" />
                {blockingSingle ? "Blocage…" : "Bloquer"}
              </Button>
            </div>
          </div>

          {/* Range */}
          <div className="flex flex-col gap-4 border border-border bg-white p-5">
            <h2 className="font-serif text-xl italic text-foreground">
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
              <Button size="lg" onClick={handleBlockRange} disabled={blockingRange}>
                <CalendarOff className="size-4" />
                {blockingRange ? "Blocage…" : "Bloquer la période"}
              </Button>
            </div>
          </div>
        </div>

        {/* Blocked list */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
            <h2 className="font-serif text-2xl italic text-foreground">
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

          {isError ? (
            <div className="py-10 text-center">
              <p className="mb-4 font-barlow text-sm text-destructive">
                Erreur lors du chargement des dates bloquées
              </p>
              <Button variant="outline" size="lg" onClick={() => mutate()}>
                Réessayer
              </Button>
            </div>
          ) : isLoading ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : sorted.length === 0 ? (
            <p className="py-10 text-center font-barlow text-sm text-foreground/50">
              Aucune date bloquée sur cette période.
            </p>
          ) : (
            <ul className="border border-border bg-white">
              {periods.map((p) => {
                const isPeriod = p.dates.length > 1;
                return (
                  <li
                    key={p.from}
                    className="flex items-center justify-between gap-4 border-b border-border/60 px-4 py-3 last:border-0"
                  >
                    <div className="min-w-0">
                      <p className="font-barlow text-sm capitalize text-foreground">
                        {isPeriod
                          ? `Du ${fmtLong(p.from)} au ${fmtLong(p.to)}`
                          : fmtLong(p.from)}
                      </p>
                      {(isPeriod || p.reason) && (
                        <p className="truncate font-barlow text-xs text-foreground/50">
                          {isPeriod && `${p.dates.length} jours`}
                          {isPeriod && p.reason && " · "}
                          {p.reason}
                        </p>
                      )}
                    </div>
                    <Button
                      variant="destructive"
                      size="lg"
                      onClick={() => setToUnblock(p)}
                    >
                      <Trash2 className="size-4" />
                      {isPeriod ? "Débloquer la période" : "Débloquer"}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={toUnblock !== null}
        title={
          toUnblock && toUnblock.dates.length > 1
            ? "Débloquer la période ?"
            : "Débloquer cette date ?"
        }
        description={
          toUnblock
            ? toUnblock.dates.length > 1
              ? `La période du ${fmtLong(toUnblock.from)} au ${fmtLong(toUnblock.to)} (${toUnblock.dates.length} jours) redeviendra réservable sur le site.`
              : `Le ${fmtLong(toUnblock.from)} redeviendra réservable sur le site.`
            : undefined
        }
        confirmLabel={
          toUnblock && toUnblock.dates.length > 1
            ? "Débloquer la période"
            : "Débloquer"
        }
        danger
        loading={unblocking}
        onConfirm={handleUnblock}
        onCancel={() => setToUnblock(null)}
      />
    </AdminPage>
  );
}

export default function AvailabilityPage() {
  return (
    <AdminGuard>
      <AvailabilityContent />
    </AdminGuard>
  );
}
