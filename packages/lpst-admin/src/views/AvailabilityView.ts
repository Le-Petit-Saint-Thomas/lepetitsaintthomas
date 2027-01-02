import type { Html } from 'effect/ui/html';

import { formatFrenchLongDay, groupIntoPeriods } from '../domain/models.ts';
import type { BlockedDate, BlockedPeriod } from '../domain/models.ts';
import {
  AdminButton,
  AdminConfirmDialog,
  AdminIcon,
  AdminPageFrame,
  AdminSpinner,
} from '../ui/Primitives.ts';

export interface AvailabilityViewOptions<M> {
  readonly blockedDates: readonly BlockedDate[];
  readonly blockingRange: boolean;
  readonly blockingSingle: boolean;
  readonly confirmUnblock: BlockedPeriod | null;
  readonly error: string | null;
  readonly filterError: string | null;
  readonly filterFrom: string;
  readonly filterTo: string;
  readonly loading: boolean;
  readonly onBlockRange: M;
  readonly onBlockSingle: M;
  readonly onCancelUnblock: M;
  readonly onChangeFilterFrom: (value: string) => M;
  readonly onChangeFilterTo: (value: string) => M;
  readonly onChangeRangeFrom: (value: string) => M;
  readonly onChangeRangeReason: (value: string) => M;
  readonly onChangeRangeTo: (value: string) => M;
  readonly onChangeSingleDate: (value: string) => M;
  readonly onChangeSingleReason: (value: string) => M;
  readonly onConfirmUnblock: M;
  readonly onRequestUnblock: (period: BlockedPeriod) => M;
  readonly onRetry: M;
  readonly rangeFrom: string;
  readonly rangeReason: string;
  readonly rangeTo: string;
  readonly singleDate: string;
  readonly singleReason: string;
  readonly todayIso: string;
  readonly unblocking: boolean;
}

const unblockDescription = (period: BlockedPeriod | null): string => {
  if (period === null) {
    return '';
  }

  if (period.dates.length > 1) {
    return `La période du ${formatFrenchLongDay(period.from)} au ${formatFrenchLongDay(period.to)} (${String(period.dates.length)} jours) redeviendra réservable sur le site.`;
  }

  return `Le ${formatFrenchLongDay(period.from)} redeviendra réservable sur le site.`;
};

export const AvailabilityView = <M>(
  h: Html.H<M>,
  options: AvailabilityViewOptions<M>
) => {
  const periods = groupIntoPeriods(options.blockedDates);

  return AdminPageFrame(h, {
    children: [
      h.div.class('flex flex-col gap-8').children(
        h.div.class('grid gap-5 md:grid-cols-2').children(
          h.form
            .class('border-border flex flex-col gap-4 border bg-white p-5')
            .on('submit', options.onBlockSingle, { preventDefault: true })
            .children(
              h.h2
                .class('text-foreground font-serif text-xl italic')
                .children('Bloquer une date'),
              h.div.class('flex flex-col gap-1.5').children(
                h.label
                  .attr('for', 'single-date')
                  .class(
                    'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                  )
                  .children('Jour'),
                h.input
                  .attrs({
                    id: 'single-date',
                    min:
                      options.todayIso.length > 0
                        ? options.todayIso
                        : undefined,
                    type: 'date',
                  })
                  .class(
                    'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full border px-3 text-sm outline-none focus-visible:ring-2'
                  )
                  .value(options.singleDate)
                  .on('input', ({ value }) => options.onChangeSingleDate(value))
              ),
              h.div.class('flex flex-col gap-1.5').children(
                h.label
                  .attr('for', 'single-reason')
                  .class(
                    'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                  )
                  .children('Motif (facultatif)'),
                h.input
                  .attrs({
                    id: 'single-reason',
                    maxlength: '255',
                    placeholder: 'Ex : Jour férié',
                    type: 'text',
                  })
                  .class(
                    'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full border px-3 text-sm outline-none focus-visible:ring-2'
                  )
                  .value(options.singleReason)
                  .on('input', ({ value }) =>
                    options.onChangeSingleReason(value)
                  )
              ),
              h.div.children(
                AdminButton(h, {
                  children: [
                    AdminIcon(h, 'calendarOff'),
                    options.blockingSingle ? 'Blocage…' : 'Bloquer',
                  ],
                  disabled: options.blockingSingle,
                  type: 'submit',
                  variant: 'primary',
                })
              )
            ),
          h.form
            .class('border-border flex flex-col gap-4 border bg-white p-5')
            .on('submit', options.onBlockRange, { preventDefault: true })
            .children(
              h.h2
                .class('text-foreground font-serif text-xl italic')
                .children('Bloquer une période'),
              h.div.class('grid gap-3 sm:grid-cols-2').children(
                h.div.class('flex flex-col gap-1.5').children(
                  h.label
                    .attr('for', 'range-from')
                    .class(
                      'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                    )
                    .children('Du'),
                  h.input
                    .attrs({
                      id: 'range-from',
                      min:
                        options.todayIso.length > 0
                          ? options.todayIso
                          : undefined,
                      type: 'date',
                    })
                    .class(
                      'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full border px-3 text-sm outline-none focus-visible:ring-2'
                    )
                    .value(options.rangeFrom)
                    .on('input', ({ value }) =>
                      options.onChangeRangeFrom(value)
                    )
                ),
                h.div.class('flex flex-col gap-1.5').children(
                  h.label
                    .attr('for', 'range-to')
                    .class(
                      'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                    )
                    .children('Au'),
                  h.input
                    .attrs({
                      id: 'range-to',
                      min: options.rangeFrom || options.todayIso || undefined,
                      type: 'date',
                    })
                    .class(
                      'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full border px-3 text-sm outline-none focus-visible:ring-2'
                    )
                    .value(options.rangeTo)
                    .on('input', ({ value }) => options.onChangeRangeTo(value))
                )
              ),
              h.div.class('flex flex-col gap-1.5').children(
                h.label
                  .attr('for', 'range-reason')
                  .class(
                    'font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase'
                  )
                  .children('Motif (facultatif)'),
                h.input
                  .attrs({
                    id: 'range-reason',
                    maxlength: '255',
                    placeholder: 'Ex : Congés annuels',
                    type: 'text',
                  })
                  .class(
                    'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-11 w-full border px-3 text-sm outline-none focus-visible:ring-2'
                  )
                  .value(options.rangeReason)
                  .on('input', ({ value }) =>
                    options.onChangeRangeReason(value)
                  )
              ),
              h.div.children(
                AdminButton(h, {
                  children: [
                    AdminIcon(h, 'calendarOff'),
                    options.blockingRange ? 'Blocage…' : 'Bloquer la période',
                  ],
                  disabled: options.blockingRange,
                  type: 'submit',
                  variant: 'primary',
                })
              )
            )
        ),
        h.div.class('flex flex-col gap-4').children(
          h.div
            .class(
              'border-border flex flex-wrap items-end justify-between gap-4 border-b pb-4'
            )
            .children(
              h.h2
                .class('text-foreground font-serif text-2xl italic')
                .children('Dates bloquées'),
              h.div.class('flex flex-wrap items-end gap-3').children(
                h.div.class('flex flex-col gap-1.5').children(
                  h.label
                    .attr('for', 'filter-from')
                    .class(
                      'font-barlow text-foreground/65 text-[11px] font-semibold tracking-[0.12em] uppercase'
                    )
                    .children('À partir du'),
                  h.input
                    .attrs({ id: 'filter-from', type: 'date' })
                    .class(
                      'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-10 w-44 border px-3 text-sm outline-none focus-visible:ring-2'
                    )
                    .value(options.filterFrom)
                    .on('input', ({ value }) =>
                      options.onChangeFilterFrom(value)
                    )
                ),
                h.div.class('flex flex-col gap-1.5').children(
                  h.label
                    .attr('for', 'filter-to')
                    .class(
                      'font-barlow text-foreground/65 text-[11px] font-semibold tracking-[0.12em] uppercase'
                    )
                    .children("Jusqu'au"),
                  h.input
                    .attrs({
                      id: 'filter-to',
                      min:
                        options.filterFrom.length > 0
                          ? options.filterFrom
                          : undefined,
                      type: 'date',
                    })
                    .class(
                      'border-input bg-white font-barlow focus-visible:border-ring focus-visible:ring-ring/30 h-10 w-44 border px-3 text-sm outline-none focus-visible:ring-2'
                    )
                    .value(options.filterTo)
                    .on('input', ({ value }) => options.onChangeFilterTo(value))
                )
              )
            ),
          options.filterError !== null &&
            h.p
              .attr('role', 'alert')
              .class('font-barlow text-destructive text-xs')
              .children(options.filterError),
          options.filterError === null &&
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
          options.filterError === null &&
            options.error === null &&
            options.loading &&
            h.div.class('flex justify-center py-16').children(AdminSpinner(h)),
          options.filterError === null &&
            options.error === null &&
            !options.loading &&
            periods.length === 0 &&
            h.p
              .class('font-barlow text-foreground/50 py-10 text-center text-sm')
              .children('Aucune date bloquée sur cette période.'),
          options.filterError === null &&
            options.error === null &&
            !options.loading &&
            periods.length > 0 &&
            h.ul.class('border-border border bg-white').children(
              periods.map((period) => {
                const isPeriod = period.dates.length > 1;
                const subtitle = [
                  isPeriod ? `${String(period.dates.length)} jours` : null,
                  period.reason,
                ]
                  .filter(
                    (part): part is string => part !== null && part.length > 0
                  )
                  .join(' · ');

                return h.li
                  .key(period.from)
                  .class(
                    'border-border/60 flex flex-wrap items-center justify-between gap-4 border-b px-4 py-3 last:border-0'
                  )
                  .children(
                    h.div
                      .class('min-w-0')
                      .children(
                        h.p
                          .class(
                            'font-barlow text-foreground text-sm first-letter:uppercase'
                          )
                          .children(
                            isPeriod
                              ? `Du ${formatFrenchLongDay(period.from)} au ${formatFrenchLongDay(period.to)}`
                              : formatFrenchLongDay(period.from)
                          ),
                        subtitle.length > 0 &&
                          h.p
                            .class(
                              'font-barlow text-foreground/50 truncate text-xs'
                            )
                            .children(subtitle)
                      ),
                    AdminButton(h, {
                      children: [
                        AdminIcon(h, 'trash'),
                        isPeriod ? 'Débloquer la période' : 'Débloquer',
                      ],
                      onPress: options.onRequestUnblock(period),
                      size: 'sm',
                      variant: 'destructive',
                    })
                  );
              })
            )
        )
      ),
      AdminConfirmDialog(h, {
        confirmLabel:
          options.confirmUnblock !== null &&
          options.confirmUnblock.dates.length > 1
            ? 'Débloquer la période'
            : 'Débloquer',
        description: unblockDescription(options.confirmUnblock),
        loading: options.unblocking,
        onCancel: options.onCancelUnblock,
        onConfirm: options.onConfirmUnblock,
        open: options.confirmUnblock !== null,
        title:
          options.confirmUnblock !== null &&
          options.confirmUnblock.dates.length > 1
            ? 'Débloquer la période ?'
            : 'Débloquer cette date ?',
      }),
    ],
    description:
      "Bloquez les jours de fermeture exceptionnelle (jours fériés, vacances) : ils n'apparaîtront plus sur le calendrier de réservation.",
    maxWidth: 'max-w-4xl',
    title: 'Disponibilités',
  });
};
