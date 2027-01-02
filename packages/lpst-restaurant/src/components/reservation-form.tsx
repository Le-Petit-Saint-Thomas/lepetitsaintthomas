import { DateField } from 'lpst-ui/components/date-field';
import { Input } from 'lpst-ui/components/input';
import { Label } from 'lpst-ui/components/label';
import { Textarea } from 'lpst-ui/components/textarea';
import { useTurnstile } from 'lpst-ui/components/turnstile';
import { cn } from 'lpst-ui/lib/utils';
import { useEffect, useMemo, useState } from 'react';
import type { SubmitEvent } from 'react';

import { ResponsivePicture } from '@/components/responsive-picture';
import { localizedPath } from '@/config/seo';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';
import { fromIsoDay, toParisIso } from '@/lib/arrival-date';
import {
  isValidPhone,
  normalizePhone,
  parseValidSeats,
} from '@/lib/booking-validation';
import { isEmail } from '@/lib/email';

type Variant = 'restaurant' | 'catering';

const LUNCH = ['12:15', '12:30', '12:45', '13:00', '13:15', '13:30', '13:45'];
const DINNER = ['19:30', '19:45', '20:00', '20:15', '20:30', '20:45', '21:00'];

const SUNDAY = 0;

const BG_IMAGE: Record<Variant, string> = {
  catering: '/photos/booking/form-catering.jpg',
  restaurant: '/photos/booking/form-restaurant.jpg',
};

type Errors = Partial<
  Record<
    'firstName' | 'lastName' | 'email' | 'phone' | 'seats' | 'date' | 'slot',
    string
  >
>;

interface BlockedDateEntry {
  readonly date: string;
  readonly reason: string | null;
}

interface ReservationPayload {
  arrivalDate?: string;
  category: 'RESTAURANT' | 'CATERING';
  comment?: string;
  email: string;
  eventLocation?: string;
  firstName: string;
  lastName: string;
  phone: string;
  seats?: number;
  turnstileToken?: string;
}

const isBlockedDatesPayload = (
  value: unknown
): value is { readonly blockedDates: readonly BlockedDateEntry[] } => {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('blockedDates' in value)
  ) {
    return false;
  }

  return Array.isArray(value.blockedDates);
};

const Field = ({
  children,
  className,
  error,
  errorId,
  htmlFor,
  label,
  required,
}: {
  readonly children: React.ReactNode;
  readonly className?: string;
  readonly error?: string;
  readonly errorId?: string;
  readonly htmlFor?: string;
  readonly label: string;
  readonly required?: boolean;
}) => {
  const Group = htmlFor ? 'div' : 'fieldset';

  return (
    <Group
      className={cn('flex min-w-0 flex-col gap-2 border-0 p-0', className)}
    >
      {htmlFor ? (
        <Label htmlFor={htmlFor} required={required}>
          {label}
        </Label>
      ) : (
        <legend className="font-barlow text-foreground/70 mb-2 p-0 text-xs font-semibold tracking-[0.12em] uppercase">
          {label}
          {required ? <span className="text-primary ml-0.5">*</span> : null}
        </legend>
      )}
      {children}
      {error ? (
        <span
          id={errorId}
          role="alert"
          className="font-barlow text-destructive text-xs"
        >
          {error}
        </span>
      ) : null}
    </Group>
  );
};

interface VariantScopedState {
  readonly errors: Errors;
  readonly slot: string;
  readonly status: 'idle' | 'ok' | 'error';
  readonly variant: Variant;
}

const validateReservation = ({
  date,
  email,
  firstName,
  isResto,
  lastName,
  phone,
  seats,
  slot,
  t,
}: {
  readonly date: Date | undefined;
  readonly email: string;
  readonly firstName: string;
  readonly isResto: boolean;
  readonly lastName: string;
  readonly phone: string;
  readonly seats: string;
  readonly slot: string;
  readonly t: ReturnType<typeof getTranslations>;
}): Errors => {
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
  } else if (!isValidPhone(phone)) {
    e.phone = t('validation.phoneInvalid');
  }

  if (!seats.trim()) {
    e.seats = t(isResto ? 'validation.seats' : 'validation.guests');
  } else if (parseValidSeats(seats) === undefined) {
    e.seats = t('validation.seatsInvalid');
  }

  if (!date) {
    e.date = t(isResto ? 'validation.date' : 'validation.dateCatering');
  }

  if (isResto && !slot) {
    e.slot = t('validation.slot');
  }

  return e;
};

const buildReservationPayload = ({
  comment,
  date,
  email,
  eventLocation,
  firstName,
  isResto,
  lastName,
  phone,
  seats,
  slot,
  turnstileToken,
}: {
  readonly comment: string;
  readonly date: Date | undefined;
  readonly email: string;
  readonly eventLocation: string;
  readonly firstName: string;
  readonly isResto: boolean;
  readonly lastName: string;
  readonly phone: string;
  readonly seats: string;
  readonly slot: string;
  readonly turnstileToken: string | undefined;
}): ReservationPayload => {
  const payload: ReservationPayload = {
    category: isResto ? 'RESTAURANT' : 'CATERING',
    email: email.trim(),
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    phone: normalizePhone(phone),
  };

  if (date) {
    // Resolve both restaurant slots and catering event dates in Europe/Paris
    // so visitors outside Paris never shift the picked civil day.
    payload.arrivalDate =
      isResto && slot ? toParisIso(date, slot) : toParisIso(date, '00:00');
  }

  if (comment.trim().length > 0) {
    payload.comment = comment.trim();
  }

  if (!isResto && eventLocation.trim().length > 0) {
    payload.eventLocation = eventLocation.trim();
  }

  const parsedSeats = parseValidSeats(seats);

  if (parsedSeats !== undefined) {
    payload.seats = parsedSeats;
  }

  if (turnstileToken) {
    payload.turnstileToken = turnstileToken;
  }

  return payload;
};

const SchedulePicker = ({
  error,
  isSunday,
  onSelect,
  slot,
  t,
}: {
  readonly error?: string;
  readonly isSunday: boolean;
  readonly onSelect: (slot: string) => void;
  readonly slot: string;
  readonly t: ReturnType<typeof getTranslations>;
}) => (
  <Field
    label={t('fields.schedule')}
    required
    error={error}
    errorId="slot-error"
    className="sm:col-span-2"
  >
    <div className="flex flex-col gap-3">
      {[
        { closed: false, name: t('slots.lunch'), slots: LUNCH },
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
                aria-pressed={slot === s}
                onClick={() => onSelect(s)}
                className={cn(
                  'font-barlow min-h-11 border px-3.5 py-2 text-sm transition-colors',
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
);

const errorDesc = (error: string | undefined, id: string) =>
  error ? id : undefined;

const ReservationSuccess = ({
  bgImage,
  dateLocale,
  locale,
  priority,
  t,
  variant,
}: {
  readonly bgImage: string;
  readonly dateLocale: string;
  readonly locale: Locale;
  readonly priority: boolean;
  readonly t: ReturnType<typeof getTranslations>;
  readonly variant: Variant;
}) => {
  const closBookUrl =
    dateLocale === 'en-GB'
      ? 'https://leclosdupetitsaintthomas.com/en/book'
      : 'https://leclosdupetitsaintthomas.com/book';

  return (
    <div className="relative overflow-hidden px-5 py-16 lg:py-24">
      <ResponsivePicture
        src={bgImage}
        alt=""
        ariaHidden
        priority={priority}
        sizes="100vw"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div className="relative z-10 mx-auto max-w-3xl bg-white/85 p-10 text-center backdrop-blur">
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
            <a
              href={localizedPath(locale, '/sejour-gastronomique-vendee')}
              className="border-primary bg-primary font-barlow hover:text-primary border px-5 py-2.5 text-xs font-semibold tracking-[0.16em] text-white uppercase transition-colors duration-300 hover:bg-transparent"
            >
              {t('stayCrossSell.guideCta')}
            </a>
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
};

export const ReservationForm = ({
  locale,
  priority = false,
  variant,
}: {
  readonly locale: Locale;
  readonly priority?: boolean;
  readonly variant: Variant;
}) => {
  const t = getTranslations(locale, 'booking');
  const dateLocale = locale === 'en' ? 'en-GB' : 'fr-FR';
  const bgImage = BG_IMAGE[variant];
  const turnstile = useTurnstile();

  const [blockedDateStrings, setBlockedDateStrings] = useState<
    readonly string[]
  >([]);

  useEffect(() => {
    let cancelled = false;

    const loadBlockedDates = async () => {
      try {
        const res = await fetch('/api/blocked-dates');

        if (!res.ok) {
          return;
        }

        const data: unknown = await res.json();

        if (!cancelled && isBlockedDatesPayload(data)) {
          setBlockedDateStrings(data.blockedDates.map((entry) => entry.date));
        }
      } catch {
        // Calendar still enforces weekly closures if API is unreachable.
      }
    };

    void loadBlockedDates();

    return () => {
      cancelled = true;
    };
  }, []);

  const blockedDays = useMemo(
    () => blockedDateStrings.map((iso) => fromIsoDay(iso)),
    [blockedDateStrings]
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

  const [variantState, setVariantState] = useState<VariantScopedState>({
    errors: {},
    slot: '',
    status: 'idle',
    variant,
  });
  const [comment, setComment] = useState('');
  const [isMutating, setIsMutating] = useState(false);

  const isResto = variant === 'restaurant';
  const isSunday = Boolean(date) && date?.getDay() === SUNDAY;
  const activeState =
    variantState.variant === variant
      ? variantState
      : { errors: {}, slot: '', status: 'idle' as const, variant };
  const { errors, slot, status } = activeState;

  const setSlot = (nextSlot: string) =>
    setVariantState({ ...activeState, slot: nextSlot });
  const setStatus = (nextStatus: 'idle' | 'ok' | 'error') =>
    setVariantState({ ...activeState, status: nextStatus });

  const onDateChange = (d?: Date) => {
    setDate(d);

    if (d && d.getDay() === SUNDAY && DINNER.includes(slot)) {
      setSlot('');
    }
  };

  const onSubmit = async (ev: SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const e = validateReservation({
      date,
      email,
      firstName,
      isResto,
      lastName,
      phone,
      seats,
      slot,
      t,
    });
    setVariantState({ ...activeState, errors: e, status: 'idle' });

    if (Object.keys(e).length > 0) {
      return;
    }

    const payload = buildReservationPayload({
      comment,
      date,
      email,
      eventLocation,
      firstName,
      isResto,
      lastName,
      phone,
      seats,
      slot,
      turnstileToken: turnstile.token,
    });

    setIsMutating(true);
    let sent: boolean;

    try {
      const response = await fetch('/api/booking', {
        body: JSON.stringify(payload),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });

      sent = response.ok;
    } catch {
      sent = false;
    }

    setIsMutating(false);
    turnstile.reset();
    setStatus(sent ? 'ok' : 'error');
  };

  if (status === 'ok') {
    return (
      <ReservationSuccess
        bgImage={bgImage}
        dateLocale={dateLocale}
        locale={locale}
        priority={priority}
        t={t}
        variant={variant}
      />
    );
  }

  return (
    <div className="relative overflow-hidden px-5 py-16 lg:py-24">
      <ResponsivePicture
        src={bgImage}
        alt=""
        ariaHidden
        priority={priority}
        sizes="100vw"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div className="relative z-10 mx-auto max-w-3xl bg-white/85 p-6 backdrop-blur md:p-10">
        <h2 className="text-primary text-center font-serif text-2xl italic md:text-3xl">
          {t(`${variant}.title`)}
        </h2>
        <p className="font-barlow text-foreground/80 mx-auto mt-3 max-w-xl text-center text-sm font-medium">
          {t(`${variant}.subtitle`)}
        </p>

        <form
          onSubmit={(ev) => {
            void onSubmit(ev);
          }}
          noValidate
          className="mt-8 grid gap-5 sm:grid-cols-2"
        >
          <Field
            label={t('fields.firstName')}
            htmlFor="firstName"
            required
            error={errors.firstName}
            errorId="firstName-error"
          >
            <Input
              id="firstName"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              aria-invalid={Boolean(errors.firstName)}
              aria-describedby={errorDesc(errors.firstName, 'firstName-error')}
            />
          </Field>
          <Field
            label={t('fields.lastName')}
            htmlFor="lastName"
            required
            error={errors.lastName}
            errorId="lastName-error"
          >
            <Input
              id="lastName"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              aria-invalid={Boolean(errors.lastName)}
              aria-describedby={errorDesc(errors.lastName, 'lastName-error')}
            />
          </Field>
          <Field
            label={t('fields.email')}
            htmlFor="email"
            required
            error={errors.email}
            errorId="email-error"
            className="sm:col-span-2"
          >
            <Input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errorDesc(errors.email, 'email-error')}
            />
          </Field>
          <Field
            label={t('fields.phone')}
            htmlFor="phone"
            required
            error={errors.phone}
            errorId="phone-error"
          >
            <Input
              id="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={errorDesc(errors.phone, 'phone-error')}
            />
          </Field>

          {isResto ? (
            <Field
              label={t('fields.seats')}
              htmlFor="seats"
              required
              error={errors.seats}
              errorId="seats-error"
            >
              <Input
                id="seats"
                type="number"
                min={1}
                max={500}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                aria-invalid={Boolean(errors.seats)}
                aria-describedby={errorDesc(errors.seats, 'seats-error')}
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
            errorId="date-error"
            className={isResto ? undefined : 'sm:col-span-1'}
          >
            <DateField
              id="date"
              value={date}
              onChange={onDateChange}
              invalid={Boolean(errors.date)}
              locale={dateLocale}
              disabled={[
                { before: today },
                { dayOfWeek: [1, 2] },
                ...blockedDays,
              ]}
            />
          </Field>

          {isResto ? null : (
            <Field
              label={t('fields.guests')}
              htmlFor="seatsC"
              required
              error={errors.seats}
              errorId="seatsC-error"
            >
              <Input
                id="seatsC"
                type="number"
                min={1}
                max={500}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                aria-invalid={Boolean(errors.seats)}
                aria-describedby={errorDesc(errors.seats, 'seatsC-error')}
              />
            </Field>
          )}

          {isResto ? (
            <SchedulePicker
              error={errors.slot}
              isSunday={isSunday}
              onSelect={setSlot}
              slot={slot}
              t={t}
            />
          ) : null}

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
            {status === 'error' ? (
              <p className="font-barlow text-destructive text-sm" role="alert">
                {t('error')}
              </p>
            ) : null}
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
            <a
              href={localizedPath(locale, '/sejour-gastronomique-vendee')}
              className="text-primary/90 hover:text-primary font-normal underline underline-offset-4 transition-colors"
            >
              {t('stayCrossSell.guideCta')}
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
};
