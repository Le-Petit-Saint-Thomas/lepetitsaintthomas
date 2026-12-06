'use client';

import {
  usePublicBlockedDates,
  fromIsoDay,
} from 'lpst-api-hooks/blocked-dates';
import { useCreateBooking } from 'lpst-api-hooks/booking';
import { DateField } from 'lpst-ui/components/date-field';
import { Input } from 'lpst-ui/components/input';
import { Label } from 'lpst-ui/components/label';
import { Textarea } from 'lpst-ui/components/textarea';
import { useTurnstile } from 'lpst-ui/components/turnstile';
import { cn } from 'lpst-ui/lib/utils';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';

import { Link } from '@/i18n/navigation';
import { toParisIso } from '@/lib/arrival-date';
import { isEmail } from '@/lib/email';

type Variant = 'restaurant' | 'catering';

// Valid service times (restaurant only) — lunch 12:15–13:45, dinner 19:30–21:00.
// Sunday is lunch service only, so the dinner group is disabled for that day.
const LUNCH = ['12:15', '12:30', '12:45', '13:00', '13:15', '13:30', '13:45'];
const DINNER = ['19:30', '19:45', '20:00', '20:15', '20:30', '20:45', '21:00'];

const SUNDAY = 0;

// Background image utility per variant (text lives in the "booking" messages).
const BG: Record<Variant, string> = {
  catering: 'bg-booking-catering-form',
  restaurant: 'bg-booking-restaurant-form',
};

type Errors = Partial<
  Record<
    'firstName' | 'lastName' | 'email' | 'phone' | 'seats' | 'date' | 'slot',
    string
  >
>;

const Field = ({
  label,
  htmlFor,
  required,
  error,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) => {
  const Group = htmlFor ? 'div' : 'fieldset';

  return (
    // With an `htmlFor` this is a single labelled field. Without one the caption
    // describes a fieldset of controls (e.g. the time-slot buttons). Its plain
    // caption names the group through aria-label without an orphaned <label>.
    <Group
      className={cn('flex min-w-0 flex-col gap-2 border-0 p-0', className)}
      aria-label={htmlFor ? undefined : label}
    >
      {htmlFor ? (
        <Label htmlFor={htmlFor} required={required}>
          {label}
        </Label>
      ) : (
        <span className="font-barlow text-foreground/70 text-xs font-semibold tracking-[0.12em] uppercase">
          {label}
          {required && <span className="text-primary ml-0.5">*</span>}
        </span>
      )}
      {children}
      {error && (
        <span className="font-barlow text-destructive text-xs">{error}</span>
      )}
    </Group>
  );
};

export const ReservationForm = ({ variant }: { variant: Variant }) => {
  const t = useTranslations('booking');
  // Date formatting + the picker's built-in strings follow the active locale
  // (en uses en-GB to match the site's "12 June 2026" day-month-year order).
  const dateLocale = useLocale() === 'en' ? 'en-GB' : 'fr-FR';
  const bg = BG[variant];
  const { createBooking, isMutating } = useCreateBooking();
  // Invisible unless Cloudflare wants the visitor to act; off without a site key.
  const turnstile = useTurnstile();

  // Admin-blocked days (holidays / exceptional closures) are hidden on top of the
  // default weekly closures below. The API's `date` strings are `YYYY-MM-DD`.
  const { blockedDates } = usePublicBlockedDates();

  const blockedDays = useMemo(
    () => blockedDates.map((b) => fromIsoDay(b.date)),
    [blockedDates]
  );

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [seats, setSeats] = useState('');
  const [date, setDate] = useState<Date | undefined>();
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const midnight = new Date(today);
    midnight.setHours(24, 0, 0, 0);

    const timeout = setTimeout(
      () => setToday(new Date()),
      midnight.getTime() - Date.now()
    );

    return () => clearTimeout(timeout);
  }, [today]);
  const [slot, setSlot] = useState<string>('');
  const [comment, setComment] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<'idle' | 'ok' | 'error'>('idle');

  const isResto = variant === 'restaurant';
  const isSunday = !!date && date.getDay() === SUNDAY;

  // Picking a Sunday after a dinner slot would otherwise submit a slot that is
  // no longer offered, so the stale selection is dropped with the date.
  const onDateChange = (d?: Date) => {
    setDate(d);

    if (d && d.getDay() === SUNDAY && DINNER.includes(slot)) {
      setSlot('');
    }
  };

  const validate = (): Errors => {
    const e: Errors = {};

    if (!firstName.trim()) {
      e.firstName = t('validation.firstName');
    }

    if (!lastName.trim()) {
      e.lastName = t('validation.lastName');
    }

    if (!email.trim()) {
      e.email = t('validation.email');
    } else if (!isEmail(email)) {
      e.email = t('validation.emailInvalid');
    }

    if (!phone.trim()) {
      e.phone = t('validation.phone');
    }

    // Seats and a date are required for both variants — the API rejects a
    // booking that's missing either (400). The time slot is restaurant-only.
    if (!seats.trim()) {
      e.seats = t(isResto ? 'validation.seats' : 'validation.guests');
    }

    if (!date) {
      e.date = t(isResto ? 'validation.date' : 'validation.dateCatering');
    }

    if (isResto && !slot) {
      e.slot = t('validation.slot');
    }

    return e;
  };

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setStatus('idle');
    const e = validate();
    setErrors(e);

    if (Object.keys(e).length > 0) {
      return;
    }

    // Combine date + time slot for the restaurant; date-only for catering. The
    // slot is a Paris wall-clock time, so it's resolved against Europe/Paris and
    // not against the device's timezone (a London or New York visitor picking
    // 12:15 must still book the 12:15 Paris service).
    let arrivalDate: string | undefined;

    if (date) {
      arrivalDate =
        isResto && slot ? toParisIso(date, slot) : new Date(date).toISOString();
    }

    // The API's phone validator only accepts digits with an optional leading
    // "+", so strip the spaces/dots/dashes people naturally type ("06 83 95 93
    // 36" → "0683959336"); otherwise the request comes back 400.
    const normalizedPhone = phone.replaceAll(/[\s.()-]/gu, '');

    const request: Parameters<typeof createBooking>[0] = {
      arrivalDate,
      category: isResto ? 'RESTAURANT' : 'CATERING',
      comment: comment || undefined,
      email,
      firstName,
      lastName,
      phone: normalizedPhone,
      seats: seats ? Number(seats) : undefined,
      turnstileToken: turnstile.token,
    };

    if (!isResto) {
      request.eventLocation = eventLocation || undefined;
    }

    let sent = false;

    try {
      await createBooking(request);
      sent = true;
    } catch {
      // A refused bot check (403) lands here too.
      sent = false;
    }

    // A token is good for one submission.
    turnstile.reset();
    setStatus(sent ? 'ok' : 'error');
  };

  if (status === 'ok') {
    const closBookUrl =
      dateLocale === 'en-GB'
        ? 'https://leclosdupetitsaintthomas.com/en/book'
        : 'https://leclosdupetitsaintthomas.com/book';

    return (
      <div className={cn(bg, 'bg-cover bg-center px-5 py-16 lg:py-24')}>
        <div className="mx-auto max-w-3xl bg-white/85 p-10 text-center backdrop-blur">
          <h2 className="text-primary font-serif text-2xl italic md:text-3xl">
            {t('thanks')}
          </h2>
          <p className="font-barlow text-foreground/80 mt-4 text-[15px] leading-relaxed font-light">
            {t(`${variant}.success`)}
          </p>
          <div className="border-border mt-8 border-t pt-6 text-center">
            <p className="text-primary font-serif text-xl italic">
              {t('stayCrossSell.title')}
            </p>
            <p className="font-barlow text-foreground/75 mx-auto mt-2 max-w-xl text-sm leading-relaxed font-light">
              {t('stayCrossSell.body')}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/sejour-gastronomique-vendee"
                className="border-primary bg-primary font-barlow hover:text-primary border px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-white uppercase transition-colors duration-300 hover:bg-transparent"
              >
                {t('stayCrossSell.guideCta')}
              </Link>
              <a
                href={closBookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="border-primary text-primary font-barlow hover:bg-primary border px-5 py-2.5 text-xs font-semibold tracking-[0.16em] uppercase transition-colors duration-300 hover:text-white"
              >
                {t('stayCrossSell.closCta')}
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(bg, 'bg-cover bg-center px-5 py-16 lg:py-24')}>
      <div className="mx-auto max-w-3xl bg-white/85 p-6 backdrop-blur md:p-10">
        <h2 className="text-primary text-center font-serif text-2xl italic md:text-3xl">
          {t(`${variant}.title`)}
        </h2>
        <p className="font-barlow text-foreground/80 mx-auto mt-3 max-w-xl text-center text-sm font-medium">
          {t(`${variant}.subtitle`)}
        </p>

        <form
          onSubmit={onSubmit}
          noValidate
          className="mt-8 grid gap-5 sm:grid-cols-2"
        >
          <Field
            label={t('fields.firstName')}
            htmlFor="firstName"
            required
            error={errors.firstName}
          >
            <Input
              id="firstName"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              aria-invalid={!!errors.firstName}
            />
          </Field>
          <Field
            label={t('fields.lastName')}
            htmlFor="lastName"
            required
            error={errors.lastName}
          >
            <Input
              id="lastName"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              aria-invalid={!!errors.lastName}
            />
          </Field>
          <Field
            label={t('fields.email')}
            htmlFor="email"
            required
            error={errors.email}
            className="sm:col-span-2"
          >
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!errors.email}
            />
          </Field>
          <Field
            label={t('fields.phone')}
            htmlFor="phone"
            required
            error={errors.phone}
          >
            <Input
              id="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={!!errors.phone}
            />
          </Field>

          {isResto ? (
            <Field
              label={t('fields.seats')}
              htmlFor="seats"
              required
              error={errors.seats}
            >
              <Input
                id="seats"
                type="number"
                min={1}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                aria-invalid={!!errors.seats}
              />
            </Field>
          ) : (
            <Field label={t('fields.eventLocation')} htmlFor="eventLocation">
              <Input
                id="eventLocation"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
              />
            </Field>
          )}

          <Field
            label={isResto ? t('fields.dateResto') : t('fields.dateCatering')}
            htmlFor="date"
            required
            error={errors.date}
            className={isResto ? undefined : 'sm:col-span-1'}
          >
            <DateField
              id="date"
              value={date}
              onChange={onDateChange}
              invalid={!!errors.date}
              locale={dateLocale}
              // Closed Monday/Tuesday, only future dates, plus admin-blocked days.
              disabled={[
                { before: today },
                { dayOfWeek: [1, 2] },
                ...blockedDays,
              ]}
            />
          </Field>

          {!isResto && (
            <Field
              label={t('fields.guests')}
              htmlFor="seatsC"
              required
              error={errors.seats}
            >
              <Input
                id="seatsC"
                type="number"
                min={1}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                aria-invalid={!!errors.seats}
              />
            </Field>
          )}

          {isResto && (
            <Field
              label={t('fields.schedule')}
              required
              error={errors.slot}
              className="sm:col-span-2"
            >
              <div className="flex flex-col gap-3">
                {[
                  { closed: false, name: t('slots.lunch'), slots: LUNCH },
                  // Sunday: lunch service only, so the dinner slots stay on
                  // screen but are rendered unavailable rather than vanishing.
                  { closed: isSunday, name: t('slots.dinner'), slots: DINNER },
                ].map((group) => (
                  <div key={group.name} className="flex flex-col gap-1.5">
                    <span className="font-barlow text-foreground/50 text-[11px] tracking-[0.12em] uppercase">
                      {group.name}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {group.slots.map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={group.closed}
                          aria-disabled={group.closed}
                          onClick={() => setSlot(s)}
                          className={cn(
                            'font-barlow border px-3 py-1.5 text-sm transition-colors',
                            'disabled:pointer-events-none disabled:opacity-50',
                            slot === s
                              ? 'border-primary bg-primary text-white'
                              : 'border-input bg-background text-foreground hover:border-primary'
                          )}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Field>
          )}

          <Field
            label={t('fields.comment')}
            htmlFor="comment"
            className="sm:col-span-2"
          >
            <Textarea
              id="comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isResto
                  ? t('placeholders.commentResto')
                  : t('placeholders.commentCatering')
              }
            />
          </Field>

          <div className="flex flex-col items-center gap-3 sm:col-span-2">
            {turnstile.widget}
            {status === 'error' && (
              <p className="font-barlow text-destructive text-sm" role="alert">
                {t('error')}
              </p>
            )}
            <button
              type="submit"
              disabled={isMutating}
              className="border-primary bg-primary font-barlow hover:text-primary inline-flex items-center justify-center border px-8 py-3.5 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-colors duration-300 hover:bg-transparent disabled:opacity-60"
            >
              {isMutating ? t('submitting') : t(`${variant}.submit`)}
            </button>
          </div>
        </form>

        <div className="border-border/70 mt-8 border-t pt-5 text-center">
          <p className="font-barlow text-foreground/65 text-xs font-light">
            {t('stayCrossSell.inlineLead')}{' '}
            <Link
              href="/sejour-gastronomique-vendee"
              className="text-primary/90 hover:text-primary font-normal underline underline-offset-4 transition-colors"
            >
              {t('stayCrossSell.guideCta')}
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
};
