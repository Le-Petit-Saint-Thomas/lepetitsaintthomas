// An email client fetches each image when the message is opened, long after
// it was sent: every image must be a PNG (no client draws SVG) the sites
// serve from their own `public/email/` folder, drawn at twice the size the
// email shows it, so it stays sharp on a retina screen.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

import {
  bookingNoticeEmail,
  bookingReceivedEmail,
  contactNoticeEmail,
  contactReceivedEmail,
  giftCardEmail,
  giftCardNoticeEmail,
  newsletterNoticeEmail,
} from './index.ts';
import type { RenderedEmail } from './index.ts';

const PACKAGES = path.join(import.meta.dirname, '..', '..');

/** Each site's address, and the folder it serves at its root. */
const SITES = new Map([
  [
    'leclosdupetitsaintthomas.com',
    path.join(PACKAGES, 'lpst-housing', 'public'),
  ],
  ['lepetitsaintthomas.com', path.join(PACKAGES, 'lpst-restaurant', 'public')],
]);

const guest = { firstName: 'Camille', lastName: 'Martin' };

const gift = {
  boxName: 'Coffret Découverte',
  firstName: 'Camille',
  fullName: 'Camille Martin',
  giftId: 'D25112026-1',
  validUntil: '25 novembre 2027',
};

const restaurantEmails = (): Promise<RenderedEmail[]> =>
  Promise.all([
    bookingReceivedEmail('reservation', { ...guest, date: 'demain', seats: 2 }),
    bookingReceivedEmail('quote', guest),
    bookingNoticeEmail('reservation', {
      ...guest,
      email: 'camille@example.com',
      phone: '0600000000',
    }),
    newsletterNoticeEmail({ email: 'camille@example.com' }),
    giftCardEmail(gift),
    giftCardNoticeEmail({
      ...gift,
      amount: '80,00',
      ordersUrl: 'https://docs.google.com/spreadsheets/',
      payerEmail: 'camille@example.com',
      payerName: 'Camille Martin',
      paymentDate: '25/11/2026 à 14:32',
      transactionId: '0AB12345CD678901E',
    }),
  ]);

const housingEmails = (): Promise<RenderedEmail[]> =>
  Promise.all([
    contactReceivedEmail({ firstName: 'Camille', message: 'Bonjour' }),
    contactNoticeEmail({
      ...guest,
      email: 'camille@example.com',
      message: 'Bonjour',
      phone: '0600000000',
    }),
  ]);

interface Image {
  readonly height: string | undefined;
  readonly src: string;
  readonly width: string | undefined;
}

const attribute = (tag: string, name: string): string | undefined =>
  new RegExp(`\\s${name}="(?<value>[^"]*)"`, 'u').exec(tag)?.groups?.['value'];

const imagesOf = (email: RenderedEmail): Image[] =>
  [...email.html.matchAll(/<img\b[^>]*>/gu)].map(([tag]) => ({
    height: attribute(tag, 'height'),
    src: attribute(tag, 'src') ?? '',
    width: attribute(tag, 'width'),
  }));

interface Pixels {
  readonly height: number;
  readonly width: number;
}

/** A PNG's size in pixels, from its header; nothing for another file. */
const pngSize = (file: string): Pixels | undefined => {
  const bytes = readFileSync(file);

  return bytes.subarray(1, 4).toString('latin1') === 'PNG'
    ? { height: bytes.readUInt32BE(20), width: bytes.readUInt32BE(16) }
    : undefined;
};

/** Where the image is in the repository, and what it holds. */
const served = ({ src }: Image) => {
  const { hostname, pathname } = new URL(src);
  const root = SITES.get(hostname);
  const file = root === undefined ? undefined : path.join(root, pathname);

  return {
    file,
    pixels: file !== undefined && existsSync(file) ? pngSize(file) : undefined,
    src,
  };
};

describe.each([
  [
    'the restaurant’s',
    restaurantEmails,
    [
      'https://lepetitsaintthomas.com/email/logo-restaurant.png',
      'https://lepetitsaintthomas.com/email/facebook-rust.png',
      'https://lepetitsaintthomas.com/email/instagram-rust.png',
      'https://lepetitsaintthomas.com/email/tripadvisor-rust.png',
    ],
  ],
  [
    'Le Clos’s',
    housingEmails,
    [
      'https://leclosdupetitsaintthomas.com/email/badge.png',
      'https://leclosdupetitsaintthomas.com/email/logo-ink.png',
      'https://leclosdupetitsaintthomas.com/email/instagram.png',
      'https://leclosdupetitsaintthomas.com/email/facebook.png',
    ],
  ],
] as const)('%s emails', (_name, emails, letterhead) => {
  test('show the letterhead and the footer’s images, in order', async () => {
    for (const email of await emails()) {
      expect(imagesOf(email).map(({ src }) => src)).toStrictEqual(letterhead);
    }
  });

  test('only show PNGs their site serves, drawn at twice their size', async () => {
    for (const email of await emails()) {
      const images = imagesOf(email);

      expect(images.map(served)).toStrictEqual(
        images.map(({ height, src, width }) => ({
          file: expect.stringMatching(/\/public\/email\/[\w-]+\.png$/u),
          pixels: { height: 2 * Number(height), width: 2 * Number(width) },
          src,
        }))
      );
    }
  });
});
