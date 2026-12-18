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
