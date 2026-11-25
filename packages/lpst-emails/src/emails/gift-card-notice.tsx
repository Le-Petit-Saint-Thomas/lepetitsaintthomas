import { Column, Link, Row, Section, Text } from '@react-email/components';

import {
  restaurant,
  RestaurantLayout,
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

const cell = {
  borderBottom: '1px solid #eeeeee',
  color: restaurant.ink,
  fontSize: 15,
  lineHeight: '22px',
  padding: '8px 0',
  verticalAlign: 'top',
} as const;

const Line = ({ label, value }: { label: string; value: string }) => (
  <Row>
    <Column style={{ ...cell, color: '#777777', width: 190 }}>{label}</Column>
    <Column style={{ ...cell, fontWeight: 'bold' }}>{value}</Column>
  </Row>
);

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
    <Text
      style={{
        color: restaurant.ink,
        fontSize: 16,
        lineHeight: '24px',
        margin: '0 0 16px',
      }}
    >
      Un bon cadeau vient d’être acheté sur le site. Il a été envoyé à
      l’acheteur, en pièce jointe ici aussi.
    </Text>
    <Section style={{ margin: '0 0 24px' }}>
      <Line label="Numéro du bon cadeau" value={giftId} />
      <Line label="Type de coffret" value={boxName} />
      <Line label="Montant" value={`${amount} €`} />
      <Line label="Acheteur" value={payerName} />
      <Line label="Email de l’acheteur" value={payerEmail} />
      <Line label="Date du paiement" value={paymentDate} />
      <Line label="Valable jusqu’au" value={validUntil} />
      <Line label="Transaction PayPal" value={transactionId} />
    </Section>
    <Text style={{ fontSize: 15, lineHeight: '22px', margin: 0 }}>
      <Link href={ordersUrl} style={{ color: restaurant.accent }}>
        Ouvrir le tableau des commandes de bons cadeaux
      </Link>
    </Text>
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
