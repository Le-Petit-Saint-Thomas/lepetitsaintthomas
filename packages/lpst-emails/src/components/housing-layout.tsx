import { createLayout } from './layout.tsx';

const SITE = 'https://leclosdupetitsaintthomas.com';

/**
 * Le Clos du Petit Saint Thomas's emails: the restaurant's page in Le Clos's
 * own identity. A white card in ink on its sky blue, linen behind what
 * matters, italic Georgia for the titles,
 * upright for the values, and a sans-serif body like the site's.
 */
export const housing = {
  /** Le Clos's sky blue. */
  accent: '#a8c5d6',
  ink: '#170f0b',
  linen: '#ede9e4',
  muted: '#7a6f6a',
  rule: '#e1d8cc',
  sans: 'Arial, Helvetica, sans-serif',
  serif: "Georgia, 'Times New Roman', serif",
} as const;

const { Action, Callout, Details, Layout, link, paragraph, Subtitle, Title } =
  createLayout({
    // Sky blue is too light for text on white: links and values stay ink.
    accent: housing.ink,
    address: '16 Grand Rue · 85710 La Garnache',
    box: housing.linen,
    button: housing.ink,
    email: 'contact@leclosdupetitsaintthomas.com',
    font: housing.sans,
    // The images, served by Le Clos's own site from
    // packages/lpst-housing/public/email: an email client fetches them when
    // the message is opened, so they must stay at these addresses. PNGs drawn
    // at twice the size shown. LPST_EMAIL_IMAGES_HOUSING points previews at
    // images not released yet (a local server of public/email); unset, the
    // emails use the site's own.
    images: process.env['LPST_EMAIL_IMAGES_HOUSING'] ?? `${SITE}/email`,
    ink: housing.ink,
    logo: {
      alt: 'Le Clos du Petit Saint Thomas',
      file: 'logo-ink.png',
      height: 57,
      width: 170,
    },
    muted: housing.muted,
    // Le Clos's sky blue around the card, as its emails' footer had it.
    page: housing.accent,
    phone: { label: '02 51 49 05 99', tel: '+33251490599' },
    rule: housing.rule,
    serif: housing.serif,
    site: SITE,
    socials: [
      {
        file: 'instagram.png',
        href: 'https://www.instagram.com/leclosdupetitsaintthomas/',
        name: 'Instagram',
      },
      {
        file: 'facebook.png',
        href: 'https://www.facebook.com/leclosdupetitsaintthomas',
        name: 'Facebook',
      },
    ],
    titleColor: housing.ink,
    // Like its site: set left, La Villa Arty across the card, outlined
    // buttons, an open details grid.
    hero: {
      alt: 'Le salon de La Villa Arty, au Clos du Petit Saint Thomas',
      file: 'villa-arty.jpg',
      height: 260,
      width: 600,
    },
    style: 'editorial',
    titleItalic: true,
    valuesItalic: false,
  });

export {
  Action,
  Callout,
  Details,
  Layout as HousingLayout,
  link,
  paragraph,
  Subtitle,
  Title,
};
