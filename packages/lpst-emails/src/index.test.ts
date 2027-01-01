import { expect, test } from 'vitest';

import {
  bookingNoticeEmail,
  bookingReceivedEmail,
  contactNoticeEmail,
  contactReceivedEmail,
  newsletterNoticeEmail,
} from './index.ts';

const guest = { firstName: 'Camille', lastName: 'Martin' };

test('a reservation acknowledgement states the party, the date and that it is unconfirmed', async () => {
  const email = await bookingReceivedEmail('reservation', {
    ...guest,
    date: 'samedi 6 décembre 2026 à 12:15',
    seats: 4,
  });

  expect(email.subject).toBe(
    'Le Petit Saint Thomas - Votre demande de réservation a bien été prise en compte'
  );
  expect(email.text).toContain('Bonjour Camille Martin,');
  expect(email.text).toMatch(/Date\s+samedi 6 décembre 2026 à 12:15/u);
  expect(email.text).toMatch(/Nombre de personnes\s+4/u);
  expect(email.text).toContain('Votre réservation n’est pas encore confirmée');
  expect(email.html).toContain('<!DOCTYPE html');
});

test('a quote acknowledgement leaves out the party and the date when they are unknown', async () => {
  const bare = await bookingReceivedEmail('quote', guest);

  const full = await bookingReceivedEmail('quote', {
    ...guest,
    date: 'lundi 1 juin 2027',
    seats: 80,
  });

  expect(bare.subject).toContain('devis traiteur');
  expect(bare.text).toContain('votre demande de devis traiteur.');
  expect(bare.text).not.toContain('Nombre de personnes');
  expect(bare.text).not.toMatch(/^Date$/mu);
  expect(full.text).toMatch(/Date\s+lundi 1 juin 2027/u);
  expect(full.text).toMatch(/Nombre de personnes\s+80/u);
});

test('the restaurant notice lists every field and dashes the missing ones', async () => {
  const email = await bookingNoticeEmail('quote', {
    ...guest,
    email: 'camille@example.com',
    eventLocation: 'Challans',
    phone: '+33600000000',
  });

  expect(email.subject).toBe(
    'Le Petit Saint Thomas - Demande de devis traiteur'
  );

  for (const [label, value] of [
    ['Nom', 'Camille Martin'],
    ['Email', 'camille@example.com'],
    ['Téléphone', '+33600000000'],
    ['Lieu de l’évènement', 'Challans'],
    ['Nombre de couverts', '-'],
    ['Date', '-'],
    ['COMMENTAIRE', '-'],
  ] as const) {
    expect(email.text).toMatch(
      new RegExp(
        `${label}\\s+${value.replaceAll(/[+]/gu, String.raw`\+`)}`,
        'u'
      )
    );
  }
});

test('visitor text is escaped in HTML and kept verbatim in plain text', async () => {
  const message = 'Bonjour <script>alert(1)</script>\nDeuxième ligne & fin';

  const email = await contactNoticeEmail({
    ...guest,
    email: 'camille@example.com',
    message,
    phone: '',
  });

  expect(email.subject).toBe(
    'Le Clos du Petit Saint Thomas - Nouveau message de Camille Martin'
  );
  expect(email.html).not.toContain('<script>');
  expect(email.html).toContain('&lt;script&gt;');
  expect(email.text).toContain('alert(1)');
  expect(email.text).not.toContain('Téléphone');
});

test('the visitor acknowledgement thanks them without quoting their message', async () => {
  const email = await contactReceivedEmail({
    firstName: 'Camille',
    message: 'Avez-vous une disponibilité en août ?',
  });

  expect(email.subject).toBe(
    'Le Clos du Petit Saint Thomas - Nous avons bien reçu votre message'
  );
  expect(email.text).toContain('Bonjour Camille,');
  expect(email.text).not.toContain('Avez-vous une disponibilité en août ?');
});

test('the newsletter notice names the subscriber', async () => {
  const email = await newsletterNoticeEmail({ email: 'camille@example.com' });

  expect(email.subject).toBe(
    'Le Petit Saint Thomas - Nouvelle inscription à notre newsletter !'
  );
  expect(email.text).toContain('NOUVELLE INSCRIPTION À LA NEWSLETTER');
  expect(email.text).toContain('camille@example.com');
  expect(email.html).toContain('href="mailto:camille@example.com"');
});

test('emails only reference images this project serves', async () => {
  const emails = await Promise.all([
    bookingReceivedEmail('reservation', { ...guest, date: 'demain', seats: 2 }),
    contactReceivedEmail({ firstName: 'Camille', message: 'Bonjour' }),
  ]);

  const sources = emails.flatMap((email) =>
    [...email.html.matchAll(/<img[^>]+src="(?<src>[^"]+)"/gu)].map(
      (match) => match.groups?.['src'] ?? ''
    )
  );

  expect(sources.length).toBeGreaterThan(0);

  for (const source of sources) {
    // The sites' own public folders, never a third party's CDN.
    expect(source).toMatch(
      /^https:\/\/(?:lepetitsaintthomas|leclosdupetitsaintthomas)\.com\//u
    );
  }
});

test('a catering quote notice without an event location still uses the quote heading', async () => {
  const email = await bookingNoticeEmail('quote', {
    ...guest,
    email: 'camille@example.com',
    phone: '06 12 34 56 78',
  });

  expect(email.subject).toBe(
    'Le Petit Saint Thomas - Demande de devis traiteur'
  );
  expect(email.html).toContain('Nouvelle demande de devis');
  expect(email.html).not.toContain('Nouvelle demande de réservation');
  expect(email.text).toContain('NOUVELLE DEMANDE DE DEVIS');
  expect(email.text).not.toContain('Lieu de l’évènement');
});

test('subject lines collapse CR/LF and strip control characters to prevent header injection', async () => {
  const email = await contactNoticeEmail({
    email: 'camille@example.com',
    firstName: 'Camille\r\nBcc: evil@example.com',
    lastName: 'Martin\nX-Injected: yes\u0000',
    message: 'Bonjour',
  });

  expect(email.subject).not.toMatch(/\p{Cc}/u);
  expect(email.subject).toBe(
    'Le Clos du Petit Saint Thomas - Nouveau message de Camille Bcc: evil@example.com Martin X-Injected: yes'
  );
});

test('mailto links encode query and fragment delimiters without altering normal addresses', async () => {
  const injected = await newsletterNoticeEmail({
    email: 'victim@example.com?cc=evil@example.com&subject=phish#frag',
  });

  expect(injected.html).toContain(
    'href="mailto:victim@example.com%3Fcc=evil@example.com%26subject=phish%23frag"'
  );
  expect(injected.html).not.toContain('href="mailto:victim@example.com?');

  const normal = await newsletterNoticeEmail({
    email: 'camille+tag@example.com',
  });

  expect(normal.html).toContain('href="mailto:camille+tag@example.com"');
});

test('phone links strip whitespace and URI parameters, and omit broken tel links', async () => {
  const withSpaces = await contactNoticeEmail({
    ...guest,
    email: 'camille@example.com',
    message: 'Bonjour',
    phone: '+33\u00A06 12.34-56 78;phone-context=evil.test',
  });

  expect(withSpaces.html).toContain('href="tel:+33612345678"');
  expect(withSpaces.html).not.toContain('phone-context=evil.test"');

  const whitespaceOnly = await contactNoticeEmail({
    ...guest,
    email: 'camille@example.com',
    message: 'Bonjour',
    phone: '   ',
  });

  expect(whitespaceOnly.text).not.toContain('Téléphone');
  expect(whitespaceOnly.html).not.toContain('href="tel:   "');

  const noDigits = await bookingNoticeEmail('reservation', {
    ...guest,
    email: 'camille@example.com',
    phone: 'non renseigné',
  });

  expect(noDigits.html).not.toContain('href="tel:"');
  expect(noDigits.text).toContain('non renseigné');
});

test('multi-line contact messages and booking comments preserve line breaks in HTML and plain text', async () => {
  const contact = await contactNoticeEmail({
    ...guest,
    email: 'camille@example.com',
    message: 'Première ligne\nDeuxième ligne\r\n\r\nQuatrième ligne',
  });

  expect(contact.html).toContain('<br/>');
  expect(contact.text).toContain(
    'Première ligne\nDeuxième ligne\n\nQuatrième ligne'
  );

  const booking = await bookingNoticeEmail('reservation', {
    ...guest,
    comment: 'Allergie aux noix\nTable calme SVP',
    email: 'camille@example.com',
    phone: '0600000000',
  });

  expect(booking.html).toContain('<br/>');
  expect(booking.text).toContain('Allergie aux noix\nTable calme SVP');
});

test('empty or whitespace optional fields fall back cleanly without empty detail cells', async () => {
  const quote = await bookingReceivedEmail('quote', {
    ...guest,
    date: '   ',
  });

  expect(quote.text).not.toMatch(/^Date$/mu);
  expect(quote.text).not.toContain('Nombre de personnes');

  const reservation = await bookingReceivedEmail('reservation', {
    ...guest,
    date: '  ',
    seats: 0,
  });

  expect(reservation.text).toMatch(/Date\s+-/u);
  expect(reservation.text).toMatch(/Nombre de personnes\s+0/u);

  const notice = await bookingNoticeEmail('quote', {
    ...guest,
    comment: '   ',
    date: '',
    email: 'camille@example.com',
    eventLocation: '   ',
    phone: '0600000000',
  });

  expect(notice.text).not.toContain('Lieu de l’évènement');
  expect(notice.text).toMatch(/Date\s+-/u);
  expect(notice.text).toMatch(/COMMENTAIRE\s+-/u);
});
