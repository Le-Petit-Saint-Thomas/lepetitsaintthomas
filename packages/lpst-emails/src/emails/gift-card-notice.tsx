import { Link, Text } from '@react-email/components';

import { mailtoHref } from '../components/format.tsx';
import {
  Action,
  Callout,
  Details,
  link,
  paragraph,
  RestaurantLayout,
  Title,
} from '../components/restaurant-layout.tsx';

/**
 * Sent by the gift-card scenario in Make, like the buyer's email: each
 * value is a Make expression, already formatted by an earlier step.
 */
export interface GiftCardNoticeProps {
  /** The amount paid, in euros, without the sign. */
  readonly amount: string;
  readonly boxName: string;
  readonly giftId: string;
  /** The orders spreadsheet the scenario adds a row to. */
  readonly ordersUrl: string;
  readonly payerEmail: string;
  readonly payerName: string;
  /** When PayPal took the payment, written out in French. */
  readonly paymentDate: string;
  /** PayPal's transaction number. */
  readonly transactionId: string;
  /** The last day the card can be used, written out in French. */
  readonly validUntil: string;
}

/** To the restaurant: a gift card was bought, issued and sent. */
export const GiftCardNotice = ({
  amount,
  boxName,
  giftId,
  ordersUrl,
  payerEmail,
  payerName,
  paymentDate,
  transactionId,
  validUntil,
}: GiftCardNoticeProps) => (
  <RestaurantLayout preview={`Nouveau bon cadeau ${giftId} - ${boxName}`}>
    <Title>Nouveau bon cadeau</Title>
    <Callout title="Un bon cadeau vient d’être acheté">
      <Text style={{ ...paragraph, fontSize: 15, lineHeight: '24px' }}>
        Il a été envoyé à l’acheteur ; le voici en pièce jointe pour l’équipe.
      </Text>
    </Callout>
    <Details
      items={[
        { label: 'Numéro du bon cadeau', value: giftId },
        { label: 'Type de coffret', value: boxName },
        { label: 'Montant', value: `${amount} €` },
        { label: 'Acheteur', value: payerName },
        {
          label: 'Email de l’acheteur',
          value: (
            <Link href={mailtoHref(payerEmail)} style={link}>
              {payerEmail}
            </Link>
          ),
        },
        { label: 'Date du paiement', value: paymentDate },
        { label: 'Valable jusqu’au', value: validUntil },
        { label: 'Transaction PayPal', value: transactionId },
      ]}
    />
    <Action href={ordersUrl}>Ouvrir le tableau des commandes</Action>
  </RestaurantLayout>
);

GiftCardNotice.PreviewProps = {
  amount: '80,00',
  boxName: 'Coffret Découverte',
  giftId: 'D25112026-1',
  ordersUrl: 'https://docs.google.com/spreadsheets/',
  payerEmail: 'jeanne@example.com',
  payerName: 'Jeanne Dupont',
  paymentDate: '25/11/2026 à 14:32',
  transactionId: '0AB12345CD678901E',
  validUntil: '25 novembre 2027',
} satisfies GiftCardNoticeProps;

// The preview server (`bun run dev`) shows a file's default export.
export default GiftCardNotice;
