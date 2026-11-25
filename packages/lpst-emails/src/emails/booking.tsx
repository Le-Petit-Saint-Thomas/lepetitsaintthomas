import { Link, Text } from '@react-email/components';

import {
  restaurant,
  RestaurantLayout,
} from '../components/restaurant-layout.tsx';

export interface BookingEmailProps {
  /** The arrival, already written out in French, when one was given. */
  readonly date?: string | undefined;
  readonly firstName: string;
  readonly lastName: string;
  readonly seats?: number | undefined;
}

export interface BookingNoticeProps extends BookingEmailProps {
  readonly comment?: string | undefined;
  readonly email: string;
  readonly eventLocation?: string | undefined;
  readonly phone: string;
}

const text = {
  color: restaurant.ink,
  fontSize: 16,
  lineHeight: '24px',
  margin: '0 0 16px',
} as const;

const link = { color: restaurant.accent } as const;

// The light box the guest's emails ended on before React Email.
const Questions = () => (
  <Text
    style={{
      ...text,
      backgroundColor: restaurant.cream,
      margin: '24px 0 0',
      padding: 10,
      textAlign: 'center',
    }}
  >
    Vous avez une question ?
    <br />
    <br />
    Envoyez nous un mail à{' '}
    <Link href="mailto:contact@lepetitsaintthomas.com" style={link}>
      contact@lepetitsaintthomas.com
    </Link>{' '}
    ou appelez nous au{' '}
    <Link href="tel:+33251490599" style={link}>
      +33 2 51 49 05 99
    </Link>
    .
  </Text>
);

/** To the guest: their table request was received and awaits confirmation. */
export const ReservationReceived = ({
  date,
  firstName,
  lastName,
  seats,
}: BookingEmailProps) => (
  <RestaurantLayout preview="Votre demande de réservation a bien été prise en compte">
    <Text style={text}>
      Bonjour {firstName} {lastName},
    </Text>
    <Text style={text}>
      Nous avons bien reçu votre demande de réservation au restaurant Le Petit
      Saint Thomas pour {seats} personnes, {date}.
    </Text>
    <Text style={text}>
      <strong>Votre réservation n&apos;est pas encore confirmée.</strong> Vous
      recevrez prochainement une confirmation de réservation de notre part. Ne
      soyez pas inquiets si vous n’avez pas de réponse le lundi et le mardi,
      nous sommes en congés. Merci !
    </Text>
    <Questions />
  </RestaurantLayout>
);

/** To the guest: their catering quote request was received. */
export const QuoteReceived = ({
  date,
  firstName,
  lastName,
  seats,
}: BookingEmailProps) => (
  <RestaurantLayout preview="Votre demande de devis traiteur a bien été prise en compte">
    <Text style={text}>
      Bonjour {firstName} {lastName},
    </Text>
    <Text style={text}>
      Nous avons bien reçu votre demande de devis
      {seats === undefined ? '' : ` pour ${seats} personnes`}
      {date === undefined ? '' : `, ${date}`}.
    </Text>
    <Text style={text}>
      Nous allons vous recontacter très prochainement. Merci !
    </Text>
    <Questions />
  </RestaurantLayout>
);

const Field = ({ label, value }: { label: string; value: string }) => (
  <Text style={{ ...text, margin: '0 0 8px' }}>
    <strong>{label}:</strong> {value}
  </Text>
);

/** To the restaurant: the details of a table or catering request. */
export const BookingNotice = ({
  comment,
  date,
  email,
  eventLocation,
  firstName,
  lastName,
  phone,
  seats,
}: BookingNoticeProps) => (
  <RestaurantLayout preview={`Demande de ${firstName} ${lastName}`}>
    <Field label="Prénom" value={firstName} />
    <Field label="Nom" value={lastName} />
    <Field label="Email" value={email} />
    <Field label="Téléphone" value={phone} />
    {eventLocation ? (
      <Field label="Lieu de l'évènement" value={eventLocation} />
    ) : null}
    <Field
      label="Nombre de couverts"
      value={seats === undefined ? '-' : String(seats)}
    />
    <Field label="Date" value={date ?? '-'} />
    <Text style={{ ...text, margin: 0, whiteSpace: 'pre-wrap' }}>
      <strong>Commentaire:</strong> {comment || '-'}
    </Text>
  </RestaurantLayout>
);

ReservationReceived.PreviewProps = {
  date: 'samedi 6 décembre 2026 à 12:15',
  firstName: 'Jeanne',
  lastName: 'Dupont',
  seats: 4,
} satisfies BookingEmailProps;

// The preview server (`bun run dev`) shows a file's default export.
export default ReservationReceived;
