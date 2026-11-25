import { Heading, Link, Section, Text } from '@react-email/components';

import {
  restaurant,
  RestaurantLayout,
} from '../components/restaurant-layout.tsx';

/**
 * Sent by the gift-card scenario in Make, not by the server: each value is
 * a Make expression (`{{16.data.giftId}}`) Make fills in when it sends the
 * email, or the text itself in a preview.
 */
export interface GiftCardEmailProps {
  /** The box bought, as the restaurant's site names it. */
  readonly boxName: string;
  /** The buyer's first name. */
  readonly firstName: string;
  /** The buyer's full name, as written on the card. */
  readonly fullName: string;
  /** The card's number, as the API issued it. */
  readonly giftId: string;
  /** The last day the card can be used, written out in French. */
  readonly validUntil: string;
}

const text = {
  color: restaurant.ink,
  fontSize: 16,
  lineHeight: '24px',
  margin: '0 0 16px',
} as const;

const link = { color: restaurant.accent } as const;

const Detail = ({ label, value }: { label: string; value: string }) => (
  <Text style={{ ...text, margin: '0 0 8px' }}>
    <span style={{ color: '#777777' }}>{label}</span>
    <br />
    <strong>{value}</strong>
  </Text>
);

/** To the buyer: the gift card, attached as a PDF, and how to use it. */
export const GiftCard = ({
  boxName,
  firstName,
  fullName,
  giftId,
  validUntil,
}: GiftCardEmailProps) => (
  <RestaurantLayout preview={`Votre bon cadeau ${giftId} est prêt`}>
    <Heading
      as="h1"
      style={{
        color: restaurant.accent,
        fontSize: 24,
        lineHeight: '32px',
        margin: '0 0 24px',
        textAlign: 'center',
      }}
    >
      Merci pour votre achat !
    </Heading>
    <Text style={text}>{`Bonjour ${firstName},`}</Text>
    <Text style={text}>
      Votre commande de bon cadeau a bien été enregistrée, et votre bon cadeau
      est prêt : vous le trouverez en pièce jointe, au format PDF, à imprimer et
      à remettre vous-même à la personne à qui vous l’offrez.
    </Text>
    <Section
      style={{
        backgroundColor: restaurant.page,
        borderLeft: `4px solid ${restaurant.accent}`,
        margin: '0 0 24px',
        padding: '16px 20px 8px',
      }}
    >
      <Detail label="Numéro du bon cadeau" value={giftId} />
      <Detail label="Acheteur" value={fullName} />
      <Detail label="Type de coffret" value={boxName} />
      <Detail label="Valable jusqu’au" value={validUntil} />
    </Section>
    <Heading
      as="h2"
      style={{
        color: restaurant.ink,
        fontSize: 18,
        lineHeight: '26px',
        margin: '0 0 12px',
      }}
    >
      Comment l’utiliser ?
    </Heading>
    <Text style={{ ...text, margin: '0 0 8px' }}>
      1. Contactez-nous pour réserver votre table.
    </Text>
    <Text style={{ ...text, margin: '0 0 8px' }}>
      {'2. Mentionnez le numéro du bon cadeau : '}
      <strong>{giftId}</strong>.
    </Text>
    <Text style={text}>
      3. Présentez le bon cadeau joint à ce message lors de votre venue.
    </Text>
    <Text style={text}>
      Une question ? Écrivez-nous à{' '}
      <Link href="mailto:contact@lepetitsaintthomas.com" style={link}>
        contact@lepetitsaintthomas.com
      </Link>{' '}
      ou appelez-nous au{' '}
      <Link href="tel:+33251490599" style={link}>
        02 51 49 05 99
      </Link>
      .
    </Text>
    <Text style={{ ...text, color: '#777777', fontSize: 13, margin: 0 }}>
      Le Petit Saint Thomas, 25 rue de Lattre de Tassigny, 85710 La Garnache. Ce
      bon cadeau a été établi automatiquement après votre paiement PayPal.
    </Text>
  </RestaurantLayout>
);

GiftCard.PreviewProps = {
  boxName: 'Coffret Découverte',
  firstName: 'Jeanne',
  fullName: 'Jeanne Dupont',
  giftId: 'D25112026-1',
  validUntil: '25 novembre 2027',
} satisfies GiftCardEmailProps;

// The preview server (`bun run dev`) shows a file's default export.
export default GiftCard;
