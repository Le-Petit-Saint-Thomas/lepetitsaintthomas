import { Link, Text } from '@react-email/components';

import {
  Callout,
  Details,
  link,
  paragraph,
  restaurant,
  RestaurantLayout,
  Subtitle,
  Title,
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
  /** The card's number, as the API issued it. */
  readonly giftId: string;
  /** The last day the card can be used, written out in French. */
  readonly validUntil: string;
}

/** To the buyer: the gift card, attached as a PDF, and how to use it. */
export const GiftCard = ({
  boxName,
  firstName,
  giftId,
  validUntil,
}: GiftCardEmailProps) => (
  <RestaurantLayout
    note="Si vous avez des questions, n’hésitez pas à nous contacter."
    preview={`Votre bon cadeau ${giftId} est prêt`}
  >
    <Title>Merci pour votre achat !</Title>
    <Text style={{ ...paragraph, margin: '0 0 6px' }}>
      {`Bonjour ${firstName},`}
    </Text>
    <Text style={paragraph}>
      Votre commande de bon cadeau a bien été enregistrée.
    </Text>
    <Callout title="Votre bon cadeau est prêt !">
      <Text style={{ ...paragraph, fontSize: 15, lineHeight: '24px' }}>
        Vous trouverez ci-joint votre bon cadeau numérique au format PDF, à
        imprimer et à remettre à son destinataire par vos soins.
      </Text>
    </Callout>
    <Details
      items={[
        { label: 'Numéro du bon cadeau', value: giftId },
        { label: 'Type de coffret', value: boxName },
        { label: 'Valable jusqu’au', value: validUntil },
      ]}
    />
    <Subtitle>Comment l’utiliser ?</Subtitle>
    <Text style={{ ...paragraph, margin: '0 0 8px' }}>
      1. Contactez-nous pour réserver votre table, au{' '}
      <Link href="tel:+33251490599" style={link}>
        02 51 49 05 99
      </Link>{' '}
      ou à{' '}
      <Link href="mailto:contact@lepetitsaintthomas.com" style={link}>
        contact@lepetitsaintthomas.com
      </Link>
      .
    </Text>
    <Text style={{ ...paragraph, margin: '0 0 8px' }}>
      {'2.  Mentionnez le numéro de votre bon cadeau : '}
      <span style={{ color: restaurant.accent, fontStyle: 'italic' }}>
        {giftId}
      </span>
      .
    </Text>
    <Text style={{ ...paragraph, margin: 0 }}>
      3. Présentez le bon cadeau joint à ce message lors de votre venue.
    </Text>
  </RestaurantLayout>
);

GiftCard.PreviewProps = {
  boxName: 'Coffret Découverte',
  firstName: 'Jeanne',
  giftId: 'D25112026-1',
  validUntil: '25 novembre 2027',
} satisfies GiftCardEmailProps;

// The preview server (`bun run dev`) shows a file's default export.
export default GiftCard;
