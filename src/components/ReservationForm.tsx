"use client";

import { useState, type FormEvent } from "react";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { DateField } from "@/components/ui/date-field";
import { useCreateBooking } from "@/hooks/booking/booking";

type Variant = "restaurant" | "catering";

// Valid service times (restaurant only) — lunch 12:00–13:30, dinner 19:30–21:00.
const LUNCH = ["12:00", "12:15", "12:30", "12:45", "13:00", "13:15", "13:30"];
const DINNER = ["19:30", "19:45", "20:00", "20:15", "20:30", "20:45", "21:00"];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COPY = {
  restaurant: {
    bg: "bg-booking-restaurant-form",
    title: "Réserver une table au restaurant",
    subtitle:
      "Votre réservation ne sera confirmée que lorsque vous aurez eu un retour de notre part.",
    submit: "Réserver",
    success:
      "Votre demande de réservation a bien été envoyée. Nous vous recontacterons pour confirmer votre réservation.",
  },
  catering: {
    bg: "bg-booking-catering-form",
    title: "Demande de devis prestation traiteur",
    subtitle:
      "Votre demande de devis ne sera confirmée que lorsque vous aurez eu un retour de notre part.",
    submit: "Envoyer",
    success:
      "Votre demande de devis a bien été envoyée. Nous vous recontacterons prochainement.",
  },
} as const;

const ERROR_MSG =
  "Nous n'avons pas pu enregistrer votre demande. Merci de nous contacter par téléphone ou directement par mail.";

type Errors = Record<string, string>;

function Field({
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
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={htmlFor} required={required}>
        {label}
      </Label>
      {children}
      {error && (
        <span className="font-barlow text-xs text-destructive">{error}</span>
      )}
    </div>
  );
}

export function ReservationForm({ variant }: { variant: Variant }) {
  const copy = COPY[variant];
  const { createBooking, isMutating } = useCreateBooking();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [eventLocation, setEventLocation] = useState("");
  const [seats, setSeats] = useState("");
  const [date, setDate] = useState<Date | undefined>();
  const [slot, setSlot] = useState<string>("");
  const [comment, setComment] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<"idle" | "ok" | "error">("idle");

  const isResto = variant === "restaurant";

  const validate = (): Errors => {
    const e: Errors = {};
    if (!firstName.trim()) e.firstName = "Merci de renseigner votre prénom";
    if (!lastName.trim()) e.lastName = "Merci de renseigner votre nom de famille";
    if (!email.trim()) e.email = "Merci de rentrer votre e-mail";
    else if (!EMAIL_RE.test(email)) e.email = "L'adresse e-mail n'est pas valide";
    if (!phone.trim()) e.phone = "Merci de rentrer votre numéro de téléphone";
    if (isResto) {
      if (!seats.trim()) e.seats = "Merci de rentrer le nombre de couverts";
      if (!date) e.date = "Merci de sélectionner votre date de réservation";
      if (!slot) e.slot = "Merci de choisir un horaire";
    }
    return e;
  };

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setStatus("idle");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) return;

    // Combine date + time slot for the restaurant; date-only for catering.
    let arrivalDate: string | undefined;
    if (date) {
      const d = new Date(date);
      if (isResto && slot) {
        const [h, m] = slot.split(":").map(Number);
        d.setHours(h, m, 0, 0);
      }
      arrivalDate = d.toISOString();
    }

    try {
      await createBooking({
        firstName,
        lastName,
        email,
        phone,
        seats: seats ? Number(seats) : undefined,
        comment: comment || undefined,
        ...(isResto ? {} : { eventLocation: eventLocation || undefined }),
        arrivalDate,
        category: isResto ? "RESTAURANT" : "CATERING",
      });
      setStatus("ok");
    } catch {
      setStatus("error");
    }
  };

  if (status === "ok") {
    return (
      <div className={cn(copy.bg, "bg-cover bg-center px-5 py-16 lg:py-24")}>
        <div className="mx-auto max-w-3xl bg-white/85 p-10 text-center backdrop-blur">
          <h2 className="font-serif text-2xl italic text-primary md:text-3xl">
            Merci !
          </h2>
          <p className="mt-4 font-barlow text-[15px] font-light leading-relaxed text-foreground/80">
            {copy.success}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(copy.bg, "bg-cover bg-center px-5 py-16 lg:py-24")}>
      <div className="mx-auto max-w-3xl bg-white/85 p-6 backdrop-blur md:p-10">
        <h2 className="text-center font-serif text-2xl italic text-primary md:text-3xl">
          {copy.title}
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center font-barlow text-sm font-medium text-foreground/80">
          {copy.subtitle}
        </p>

        <form onSubmit={onSubmit} noValidate className="mt-8 grid gap-5 sm:grid-cols-2">
          <Field label="Prénom" htmlFor="firstName" required error={errors.firstName}>
            <Input
              id="firstName"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              aria-invalid={!!errors.firstName}
            />
          </Field>
          <Field label="Nom de famille" htmlFor="lastName" required error={errors.lastName}>
            <Input
              id="lastName"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              aria-invalid={!!errors.lastName}
            />
          </Field>
          <Field label="E-mail" htmlFor="email" required error={errors.email} className="sm:col-span-2">
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!errors.email}
            />
          </Field>
          <Field label="Numéro de téléphone" htmlFor="phone" required error={errors.phone}>
            <Input
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              aria-invalid={!!errors.phone}
            />
          </Field>

          {isResto ? (
            <Field label="Nombre de couverts" htmlFor="seats" required error={errors.seats}>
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
            <Field label="Lieu de l'évènement" htmlFor="eventLocation">
              <Input
                id="eventLocation"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
              />
            </Field>
          )}

          <Field
            label={isResto ? "Date souhaitée" : "Date de l'évènement"}
            htmlFor="date"
            required={isResto}
            error={errors.date}
            className={isResto ? undefined : "sm:col-span-1"}
          >
            <DateField
              id="date"
              value={date}
              onChange={setDate}
              invalid={!!errors.date}
              // Closed Monday/Tuesday, and only future dates.
              disabled={[{ before: new Date() }, { dayOfWeek: [1, 2] }]}
            />
          </Field>

          {!isResto && (
            <Field label="Nombre de convives attendus" htmlFor="seatsC">
              <Input
                id="seatsC"
                type="number"
                min={1}
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
              />
            </Field>
          )}

          {isResto && (
            <Field label="Horaire" required error={errors.slot} className="sm:col-span-2">
              <div className="flex flex-col gap-3">
                {[
                  { name: "Déjeuner", slots: LUNCH },
                  { name: "Dîner", slots: DINNER },
                ].map((group) => (
                  <div key={group.name} className="flex flex-col gap-1.5">
                    <span className="font-barlow text-[11px] uppercase tracking-[0.12em] text-foreground/50">
                      {group.name}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {group.slots.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setSlot(s)}
                          className={cn(
                            "border px-3 py-1.5 font-barlow text-sm transition-colors",
                            slot === s
                              ? "border-primary bg-primary text-white"
                              : "border-input bg-background text-foreground hover:border-primary"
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

          <Field label="Commentaire" htmlFor="comment" className="sm:col-span-2">
            <Textarea
              id="comment"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                isResto
                  ? "Merci de nous préciser si vous avez des allergies ou des régimes alimentaires spécifiques."
                  : "Merci de nous donner un maximum d'indications sur la nature de votre évènement et vos souhaits afin que nous puissions cibler au mieux votre demande."
              }
            />
          </Field>

          <div className="flex flex-col items-center gap-3 sm:col-span-2">
            {status === "error" && (
              <p className="font-barlow text-sm text-destructive" role="alert">
                {ERROR_MSG}
              </p>
            )}
            <button
              type="submit"
              disabled={isMutating}
              className="inline-flex items-center justify-center border border-primary bg-primary px-8 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary disabled:opacity-60"
            >
              {isMutating ? "Envoi…" : copy.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
