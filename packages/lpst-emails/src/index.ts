// Every email the server sends, as a subject with its HTML and plain-text
// bodies. Templates are React components (React Email); the server only
// calls these functions and hands the result to its transport.
import { render } from '@react-email/render';
import { createElement } from 'react';
import type { ReactElement } from 'react';

import {
  BookingNotice,
  QuoteReceived,
  ReservationReceived,
} from './emails/booking.tsx';
import type {
  BookingEmailProps,
  BookingNoticeProps,
} from './emails/booking.tsx';
import { ContactNotice, ContactReceived } from './emails/contact.tsx';
import type { ContactEmailProps } from './emails/contact.tsx';
import { NewsletterNotice } from './emails/newsletter.tsx';
import type { NewsletterNoticeProps } from './emails/newsletter.tsx';

export type {
  BookingEmailProps,
  BookingNoticeProps,
} from './emails/booking.tsx';

export type { ContactEmailProps } from './emails/contact.tsx';

export type { NewsletterNoticeProps } from './emails/newsletter.tsx';

export interface RenderedEmail {
  readonly html: string;
  readonly subject: string;
  readonly text: string;
}

export type BookingKind = 'reservation' | 'quote';

const rendered = async (
  subject: string,
  element: ReactElement
): Promise<RenderedEmail> => {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ]);

  return { html, subject, text };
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
    createElement(BookingNotice, props)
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
