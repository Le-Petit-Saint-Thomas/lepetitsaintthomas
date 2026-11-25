import { Link, Text } from '@react-email/components';

import {
  Callout,
  Detail,
  Details,
  link,
  paragraph,
  RestaurantLayout,
  Subtitle,
  Title,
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

const QUESTIONS = (
  <>
    Une question ? Écrivez-nous à contact@lepetitsaintthomas.com
    <br />
    ou appelez-nous au 02 51 49 05 99.
  </>
);

/** To the guest: their table request was received and awaits confirmation. */
export const ReservationReceived = ({
  date,
  firstName,
  lastName,
  seats,
}: BookingEmailProps) => (
  <RestaurantLayout
    note={QUESTIONS}
    preview="Votre demande de réservation a bien été prise en compte"
  >
    <Title>Merci pour votre demande !</Title>
    <Text style={{ ...paragraph, margin: '0 0 6px' }}>
      Bonjour {firstName} {lastName},
    </Text>
    <Text style={paragraph}>
      Nous avons bien reçu votre demande de réservation au restaurant Le Petit
      Saint Thomas.
    </Text>
    <Details>
      <Detail label="Date" value={date ?? '-'} />
      <Detail
        label="Nombre de personnes"
        value={seats === undefined ? '-' : String(seats)}
      />
    </Details>
    <Callout title="Votre réservation n’est pas encore confirmée">
      <Text style={{ ...paragraph, fontSize: 15, lineHeight: '24px' }}>
        Vous recevrez prochainement une confirmation de notre part. Ne soyez pas
        inquiets si vous n’avez pas de réponse le lundi et le mardi : nous
        sommes en congés. Merci !
      </Text>
    </Callout>
  </RestaurantLayout>
);

/** To the guest: their catering quote request was received. */
export const QuoteReceived = ({
  date,
  firstName,
  lastName,
  seats,
}: BookingEmailProps) => (
  <RestaurantLayout
    note={QUESTIONS}
    preview="Votre demande de devis traiteur a bien été prise en compte"
  >
    <Title>Merci pour votre demande !</Title>
    <Text style={{ ...paragraph, margin: '0 0 6px' }}>
      Bonjour {firstName} {lastName},
    </Text>
    <Text style={paragraph}>
      Nous avons bien reçu votre demande de devis traiteur.
    </Text>
    {date === undefined && seats === undefined ? null : (
      <Details>
        {date === undefined ? null : <Detail label="Date" value={date} />}
        {seats === undefined ? null : (
          <Detail label="Nombre de personnes" value={String(seats)} />
        )}
      </Details>
    )}
    <Callout title="Nous revenons vers vous très vite">
      <Text style={{ ...paragraph, fontSize: 15, lineHeight: '24px' }}>
        Nous allons vous recontacter très prochainement pour préparer votre
        devis. Merci !
      </Text>
    </Callout>
  </RestaurantLayout>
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
    <Title>
      {eventLocation
        ? 'Nouvelle demande de devis'
        : 'Nouvelle demande de réservation'}
    </Title>
    <Details>
      <Detail label="Nom" value={`${firstName} ${lastName}`} />
      <Detail
        label="Email"
        value={
          <Link href={`mailto:${email}`} style={link}>
            {email}
          </Link>
        }
      />
      <Detail
        label="Téléphone"
        value={
          <Link href={`tel:${phone.replaceAll(' ', '')}`} style={link}>
            {phone}
          </Link>
        }
      />
      {eventLocation ? (
        <Detail label="Lieu de l’évènement" value={eventLocation} />
      ) : null}
      <Detail
        label="Nombre de couverts"
        value={seats === undefined ? '-' : String(seats)}
      />
      <Detail label="Date" value={date ?? '-'} />
    </Details>
    <Subtitle>Commentaire</Subtitle>
    <Text style={{ ...paragraph, margin: 0, whiteSpace: 'pre-wrap' }}>
      {comment || '-'}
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
