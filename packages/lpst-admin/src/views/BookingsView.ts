import type { Html } from 'effect/ui/html';

import {
  CATEGORY_LABELS,
  formatFrenchDateTime,
  isoDayOf,
} from '../domain/models.ts';
import type { Booking, BookingCategory } from '../domain/models.ts';
import {
  AdminButton,
  AdminIcon,
  AdminPageFrame,
  AdminSpinner,
  cx,
} from '../ui/Primitives.ts';

export const BOOKINGS_PAGE_SIZE = 50;

export type BookingCategoryFilter = '' | BookingCategory;

export interface BookingsViewOptions<M> {
  readonly arrivalDateFilter: string;
  readonly bookings: readonly Booking[];
  readonly categoryFilter: BookingCategoryFilter;
  readonly createdDateFilter: string;
  readonly error: string | null;
  readonly exporting: boolean;
  readonly loading: boolean;
  readonly onChangeArrivalDateFilter: (value: string) => M;
  readonly onChangeCategoryFilter: (value: BookingCategoryFilter) => M;
  readonly onChangeCreatedDateFilter: (value: string) => M;
  readonly onCopyCell: (text: string) => M;
  readonly onExportCsv: M;
  readonly onNextPage: M;
  readonly onPrevPage: M;
  readonly onRetry: M;
  readonly page: number;
  readonly total: number;
}

const TABLE_HEADERS = [
  "Date d'arrivée",
  'Nom',
  'Email',
  'Téléphone',
  'Couverts',
  'Catégorie',
  'Commentaire',
  'Créée le',
] as const;

const CopyCell = <M>(
  h: Html.H<M>,
  text: string,
  onCopy: (value: string) => M,
  className?: string
) => {
  const trimmed = text.trim();
  const copyable = trimmed.length > 0 && trimmed !== '—';

  if (!copyable) {
    return h.td
      .class(cx('px-3 py-3 align-top', className ?? 'whitespace-nowrap'))
      .children(text);
  }

  return h.td
    .class(cx('px-3 py-3 align-top', className ?? 'whitespace-nowrap'))
    .children(
      h.button
        .attrs({
          'aria-label': `Copier ${trimmed}`,
          title: 'Cliquer pour copier',
          type: 'button',
        })
        .class(
          'hover:text-primary-solid focus-visible:ring-ring cursor-pointer border-0 bg-transparent p-0 text-left text-inherit transition-colors focus-visible:ring-2 focus-visible:outline-none'
        )
        .on('click', onCopy(trimmed))
        .children(text)
    );
};

const toCategoryFilter = (value: string): BookingCategoryFilter => {
  if (value === 'RESTAURANT' || value === 'CATERING' || value === 'WINEBAR') {
    return value;
  }

  return '';
};

export const BookingsView = <M>(
  h: Html.H<M>,
  options: BookingsViewOptions<M>
) => {
  const filtered = options.bookings.filter((booking) => {
    if (
      options.categoryFilter !== '' &&
      booking.category !== options.categoryFilter
    ) {
      return false;
    }

    if (
      options.arrivalDateFilter.length > 0 &&
      isoDayOf(booking.arrivalDate) !== options.arrivalDateFilter
    ) {
      return false;
    }

    if (
      options.createdDateFilter.length > 0 &&
      isoDayOf(booking.createdAt) !== options.createdDateFilter
    ) {
      return false;
    }

    return true;
  });

  const totalPages = Math.max(1, Math.ceil(options.total / BOOKINGS_PAGE_SIZE));
  const hasFilters =
    options.categoryFilter !== '' ||
    options.arrivalDateFilter.length > 0 ||
    options.createdDateFilter.length > 0;
  const countLabel = hasFilters
    ? `${String(filtered.length)} sur ${String(options.total)} réservation${options.total > 1 ? 's' : ''}`
    : `${String(options.total)} réservation${options.total > 1 ? 's' : ''}`;

  return AdminPageFrame(h, {
    action: AdminButton(h, {
      children: [
        AdminIcon(h, 'download'),
        options.exporting ? 'Export…' : 'Export CSV',
      ],
      disabled: options.exporting,
      onPress: options.onExportCsv,
      variant: 'primary',
    }),
    children: [
      options.error !== null &&
        h.div.class('py-10 text-center').children(
          h.p
            .class('font-barlow text-destructive mb-4 text-sm')
            .children(options.error),
          AdminButton(h, {
            children: ['Réessayer'],
            onPress: options.onRetry,
            variant: 'outline',
          })
        ),
      options.error === null &&
        h.div.class('mb-5 flex flex-wrap items-end gap-3').children(
          h.div.class('flex flex-col gap-1.5').children(
            h.label
              .attr('for', 'booking-category-filter')
              .class(
                'font-barlow text-foreground/65 text-[11px] font-semibold tracking-[0.12em] uppercase'
              )
              .children('Catégorie'),
            h.div.class('relative').children(
              h.select
                .attr('id', 'booking-category-filter')
                .class(
                  'border-input bg-white font-barlow text-foreground hover:border-primary/60 focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full min-w-48 cursor-pointer appearance-none border pr-9 pl-3 text-sm transition-colors outline-none focus-visible:ring-2'
                )
                .value(options.categoryFilter)
                .on('change', ({ value }) =>
                  options.onChangeCategoryFilter(toCategoryFilter(value))
                )
                .children(
                  h.option.attr('value', '').children('Toutes catégories'),
                  h.option
                    .attr('value', 'RESTAURANT')
                    .children(CATEGORY_LABELS.RESTAURANT),
                  h.option
                    .attr('value', 'WINEBAR')
                    .children(CATEGORY_LABELS.WINEBAR),
                  h.option
                    .attr('value', 'CATERING')
                    .children(CATEGORY_LABELS.CATERING)
                ),
              AdminIcon(
                h,
                'chevronDown',
                'text-foreground/45 pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 shrink-0'
              )
            )
          ),
          h.div.class('flex flex-col gap-1.5').children(
            h.label
              .attr('for', 'booking-arrival-filter')
              .class(
                'font-barlow text-foreground/65 text-[11px] font-semibold tracking-[0.12em] uppercase'
              )
              .children("Date d'arrivée"),
            h.input
              .attrs({ id: 'booking-arrival-filter', type: 'date' })
              .class(
                'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-48 border px-3 text-sm outline-none focus-visible:ring-2'
              )
              .value(options.arrivalDateFilter)
              .on('input', ({ value }) =>
                options.onChangeArrivalDateFilter(value)
              )
          ),
          h.div.class('flex flex-col gap-1.5').children(
            h.label
              .attr('for', 'booking-created-filter')
              .class(
                'font-barlow text-foreground/65 text-[11px] font-semibold tracking-[0.12em] uppercase'
              )
              .children('Date de création'),
            h.input
              .attrs({ id: 'booking-created-filter', type: 'date' })
              .class(
                'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-48 border px-3 text-sm outline-none focus-visible:ring-2'
              )
              .value(options.createdDateFilter)
              .on('input', ({ value }) =>
                options.onChangeCreatedDateFilter(value)
              )
          )
        ),
      options.error === null &&
        options.loading &&
        h.div.class('flex justify-center py-16').children(AdminSpinner(h)),
      options.error === null &&
        !options.loading &&
        h.div.children(
          h.div.class('border-border overflow-x-auto border bg-white').children(
            h.table
              .class('font-barlow w-full border-collapse text-sm')
              .children(
                h.thead.children(
                  h.tr
                    .class('border-border bg-cream/60 border-b text-left')
                    .children(
                      TABLE_HEADERS.map((header) =>
                        h.th
                          .key(header)
                          .attr('scope', 'col')
                          .class(
                            'text-foreground/55 px-3 py-3 text-[11px] font-semibold tracking-[0.1em] whitespace-nowrap uppercase'
                          )
                          .children(header)
                      )
                    )
                ),
                h.tbody.children(
                  filtered.length === 0 &&
                    h.tr.children(
                      h.td
                        .attr('colspan', '8')
                        .class('text-foreground/50 px-3 py-10 text-center')
                        .children('Aucune réservation')
                    ),
                  filtered.length > 0 &&
                    filtered.map((booking) =>
                      h.tr
                        .key(booking.id)
                        .class(
                          'border-border/60 hover:bg-cream/40 border-b last:border-0'
                        )
                        .children(
                          CopyCell(
                            h,
                            formatFrenchDateTime(booking.arrivalDate),
                            options.onCopyCell
                          ),
                          CopyCell(
                            h,
                            `${booking.firstName} ${booking.lastName}`,
                            options.onCopyCell
                          ),
                          CopyCell(h, booking.email, options.onCopyCell),
                          CopyCell(h, booking.phone, options.onCopyCell),
                          CopyCell(
                            h,
                            booking.seats === undefined
                              ? '—'
                              : String(booking.seats),
                            options.onCopyCell,
                            'text-center whitespace-nowrap'
                          ),
                          CopyCell(
                            h,
                            CATEGORY_LABELS[booking.category],
                            options.onCopyCell
                          ),
                          CopyCell(
                            h,
                            booking.comment ?? '—',
                            options.onCopyCell,
                            'max-w-xs break-words whitespace-normal'
                          ),
                          CopyCell(
                            h,
                            formatFrenchDateTime(booking.createdAt),
                            options.onCopyCell
                          )
                        )
                    )
                )
              )
          ),
          h.div.class('mt-5 flex items-center justify-between').children(
            h.span
              .class('font-barlow text-foreground/60 text-sm')
              .children(countLabel),
            h.div.class('flex items-center gap-3').children(
              AdminButton(h, {
                ariaLabel: 'Page précédente',
                children: [AdminIcon(h, 'chevronLeft')],
                disabled: options.page <= 1,
                onPress: options.onPrevPage,
                size: 'icon',
                variant: 'outline',
              }),
              h.span
                .class('font-barlow text-foreground/65 text-sm')
                .children(`${String(options.page)} / ${String(totalPages)}`),
              AdminButton(h, {
                ariaLabel: 'Page suivante',
                children: [AdminIcon(h, 'chevronRight')],
                disabled: options.page >= totalPages,
                onPress: options.onNextPage,
                size: 'icon',
                variant: 'outline',
              })
            )
          )
        ),
    ],
    description: 'Consultez les réservations et exportez les emails en CSV.',
    maxWidth: 'max-w-6xl',
    title: 'Réservations',
  });
};
