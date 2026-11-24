'use client';

import { useBookings, exportBookingEmailsCsv } from 'lpst-api-hooks/booking';
import type { Booking } from 'lpst-api-hooks/types';
import { CATEGORY_LABELS } from 'lpst-api-hooks/types';
import { Button } from 'lpst-ui/components/button';
import { DateField } from 'lpst-ui/components/date-field';
import { Spinner } from 'lpst-ui/components/spinner';
import { Download, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { AdminGuard } from '@/components/admin-guard';
import { AdminPage } from '@/components/admin-page';
import { runSettledAction } from '@/lib/async-action';

const PAGE_SIZE = 50;

type Category = Booking['category'];

const isSameDay = (iso: string, d: Date) => {
  const a = new Date(iso);

  return (
    a.getFullYear() === d.getFullYear() &&
    a.getMonth() === d.getMonth() &&
    a.getDate() === d.getDate()
  );
};

const dateOptions: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
};

const dateTimeOptions: Intl.DateTimeFormatOptions = {
  ...dateOptions,
  hour: '2-digit',
  minute: '2-digit',
};

const dt = (date?: string, withTime = true) =>
  date
    ? new Date(date).toLocaleDateString(
        'fr-FR',
        withTime ? dateTimeOptions : dateOptions
      )
    : '—';

/** Click-to-copy table cell. */
const Cell = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <td
    onClick={(e) => {
      const text = e.currentTarget.textContent?.trim();

      if (text && text !== '—') {
        navigator.clipboard.writeText(text);
        toast.success('Copié');
      }
    }}
    className={`cursor-pointer px-3 py-3 align-top whitespace-nowrap ${className ?? ''}`}
  >
    {children}
  </td>
);

const BookingsContent = () => {
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<Category | ''>('');
  const [dateFilter, setDateFilter] = useState<Date | undefined>();

  const [createdDateFilter, setCreatedDateFilter] = useState<
    Date | undefined
  >();

  const { data, isLoading, isError, mutate } = useBookings(page, PAGE_SIZE);

  const filtered = useMemo(() => {
    let rows = data?.bookings || [];

    if (categoryFilter) {
      rows = rows.filter((b) => b.category === categoryFilter);
    }

    if (dateFilter) {
      rows = rows.filter(
        (b) => b.arrivalDate && isSameDay(b.arrivalDate, dateFilter)
      );
    }

    if (createdDateFilter) {
      rows = rows.filter(
        (b) => b.createdAt && isSameDay(b.createdAt, createdDateFilter)
      );
    }

    return rows;
  }, [data?.bookings, categoryFilter, dateFilter, createdDateFilter]);

  const total = data?.count || 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const handleExport = async () => {
    setExporting(true);
    await runSettledAction(
      async () => {
        try {
          await exportBookingEmailsCsv();
          toast.success('Export CSV téléchargé');
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : "Erreur lors de l'export"
          );
        }
      },
      () => {
        setExporting(false);
      }
    );
  };

  if (isError) {
    return (
      <AdminPage title="Réservations">
        <div className="py-10 text-center">
          <p className="font-barlow text-destructive mb-4 text-sm">
            Erreur lors du chargement des réservations
          </p>
          <Button variant="outline" size="lg" onClick={() => mutate()}>
            Réessayer
          </Button>
        </div>
      </AdminPage>
    );
  }

  return (
    <AdminPage
      title="Réservations"
      description="Consultez les réservations et exportez les emails en CSV."
      maxWidth="max-w-6xl"
      action={
        <Button size="lg" onClick={handleExport} disabled={exporting}>
          <Download className="size-4" />
          {exporting ? 'Export…' : 'Export CSV'}
        </Button>
      }
    >
      {/* Filters */}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <select
          value={categoryFilter}
          onChange={(e) => {
            const { value } = e.target;

            if (
              value === '' ||
              value === 'RESTAURANT' ||
              value === 'CATERING'
            ) {
              setCategoryFilter(value);
            }
          }}
          className="border-input bg-background font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 min-w-44 border px-3 text-sm outline-none focus-visible:ring-2"
        >
          <option value="">Toutes catégories</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <div className="w-56">
          <DateField
            value={dateFilter}
            onChange={setDateFilter}
            placeholder="Date d'arrivée"
            clearable
          />
        </div>
        <div className="w-56">
          <DateField
            value={createdDateFilter}
            onChange={setCreatedDateFilter}
            placeholder="Date de création"
            clearable
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <>
          <div className="border-border overflow-x-auto border bg-white">
            <table className="font-barlow w-full border-collapse text-sm">
              <thead>
                <tr className="border-border bg-cream/60 border-b text-left">
                  {[
                    "Date d'arrivée",
                    'Nom',
                    'Email',
                    'Téléphone',
                    'Couverts',
                    'Catégorie',
                    'Commentaire',
                    'Créée le',
                  ].map((h) => (
                    <th
                      key={h}
                      className="text-foreground/50 px-3 py-3 text-[11px] font-semibold tracking-[0.1em] whitespace-nowrap uppercase"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td
                      colSpan={8}
                      className="text-foreground/50 px-3 py-10 text-center"
                    >
                      Aucune réservation
                    </td>
                  </tr>
                ) : (
                  filtered.map((b) => (
                    <tr
                      key={b.id}
                      className="border-border/60 hover:bg-cream/40 border-b last:border-0"
                    >
                      <Cell>{dt(b.arrivalDate)}</Cell>
                      <Cell>
                        {b.firstName} {b.lastName}
                      </Cell>
                      <Cell>{b.email}</Cell>
                      <Cell>{b.phone}</Cell>
                      <Cell className="text-center">{b.seats ?? '—'}</Cell>
                      <Cell>{CATEGORY_LABELS[b.category] || b.category}</Cell>
                      <Cell>
                        <span className="block max-w-xs break-words whitespace-normal">
                          {b.comment || '—'}
                        </span>
                      </Cell>
                      <Cell>{dt(b.createdAt)}</Cell>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="mt-5 flex items-center justify-between">
            <span className="font-barlow text-foreground/60 text-sm">
              {total} réservation{total > 1 ? 's' : ''}
            </span>
            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                size="icon"
                aria-label="Page précédente"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="font-barlow text-foreground/60 text-sm">
                {page} / {pages}
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="Page suivante"
                disabled={page >= pages}
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        </>
      )}
    </AdminPage>
  );
};

const BookingsPage = () => (
  <AdminGuard>
    <BookingsContent />
  </AdminGuard>
);

export default BookingsPage;
