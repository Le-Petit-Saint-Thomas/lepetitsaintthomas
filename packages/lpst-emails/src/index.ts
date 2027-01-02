// Every email the restaurant sends, as a subject with its HTML and
// plain-text bodies. Templates are React components (React Email): the
// server calls these functions and hands the result to its transport; the
// gift-card scenario (lpst-automation) renders its two with Make
// expressions for values, and Make fills them in when it sends them.
import { render } from '@react-email/render';
import { createElement } from 'react';
import type { ReactElement } from 'react';

import { sanitizeSubject } from './components/format.tsx';
import {
  BookingNotice,
  QuoteReceived,
  ReservationReceived,
} from './emails/booking.tsx';
import type {
  BookingEmailProps,
  BookingKind,
  BookingNoticeProps,
} from './emails/booking.tsx';
import { ContactNotice, ContactReceived } from './emails/contact.tsx';
import type { ContactEmailProps } from './emails/contact.tsx';
import { GiftCardNotice } from './emails/gift-card-notice.tsx';
import type { GiftCardNoticeProps } from './emails/gift-card-notice.tsx';
import { GiftCard } from './emails/gift-card.tsx';
import type { GiftCardEmailProps } from './emails/gift-card.tsx';
import { NewsletterNotice } from './emails/newsletter.tsx';
import type { NewsletterNoticeProps } from './emails/newsletter.tsx';

export type {
  BookingEmailProps,
  BookingKind,
  BookingNoticeProps,
} from './emails/booking.tsx';

export type { ContactEmailProps } from './emails/contact.tsx';

export type { GiftCardNoticeProps } from './emails/gift-card-notice.tsx';

export type { GiftCardEmailProps } from './emails/gift-card.tsx';

export type { NewsletterNoticeProps } from './emails/newsletter.tsx';

export interface RenderedEmail {
  readonly html: string;
  readonly subject: string;
  readonly text: string;
}

const rendered = async (
  subject: string,
  element: ReactElement
): Promise<RenderedEmail> => {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return { html, subject: sanitizeSubject(subject), text };
};

const requestName = (kind: BookingKind): string =>
  kind === 'reservation' ? 'réservation' : 'devis traiteur';

/** To the guest, after a table or catering request. */
export const bookingReceivedEmail = (
  kind: BookingKind,
  props: BookingEmailProps
): Promise<RenderedEmail> =>
  rendered(
    `Le Petit Saint Thomas - Votre demande de ${requestName(kind)} a bien été prise en compte`,
    createElement(
      kind === 'reservation' ? ReservationReceived : QuoteReceived,
      props
    )
  );

/** To the restaurant, with the request's details. */
export const bookingNoticeEmail = (
  kind: BookingKind,
  props: BookingNoticeProps
): Promise<RenderedEmail> =>
  rendered(
    `Le Petit Saint Thomas - Demande de ${requestName(kind)}`,
    createElement(BookingNotice, { ...props, kind })
  );

/** To the restaurant, after a newsletter subscription. */
export const newsletterNoticeEmail = (
  props: NewsletterNoticeProps
): Promise<RenderedEmail> =>
  rendered(
    'Le Petit Saint Thomas - Nouvelle inscription à notre newsletter !',
    createElement(NewsletterNotice, props)
  );

/** To the visitor, after a message to Le Clos. */
export const contactReceivedEmail = (
  props: Pick<ContactEmailProps, 'firstName' | 'message'>
): Promise<RenderedEmail> =>
  rendered(
    'Le Clos du Petit Saint Thomas - Nous avons bien reçu votre message',
    createElement(ContactReceived, props)
  );

/** To Le Clos, with the visitor's message. */
export const contactNoticeEmail = (
  props: ContactEmailProps
): Promise<RenderedEmail> =>
  rendered(
    `Le Clos du Petit Saint Thomas - Nouveau message de ${props.firstName} ${props.lastName}`,
    createElement(ContactNotice, props)
  );

/** To the buyer of a gift card, the card attached (by Make) as a PDF. */
export const giftCardEmail = (
  props: GiftCardEmailProps
): Promise<RenderedEmail> =>
  rendered(
    'Bon cadeau - Le Petit Saint Thomas',
    createElement(GiftCard, props)
  );

/** To the restaurant, after a gift card was bought and sent. */
export const giftCardNoticeEmail = (
  props: GiftCardNoticeProps
): Promise<RenderedEmail> =>
  rendered(
    `Nouveau bon cadeau ${props.giftId} — ${props.boxName}`,
    createElement(GiftCardNotice, props)
  );
