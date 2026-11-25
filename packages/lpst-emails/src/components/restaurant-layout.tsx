import { createLayout } from './layout.tsx';

const SITE = 'https://lepetitsaintthomas.com';

/**
 * Le Petit Saint Thomas's emails, after the gift card's email the restaurant
 * liked: a white page, Georgia, rust for what matters, a thin rule between
 * the logo and the message, and the address in small grey at the end.
 */
export const restaurant = {
  accent: '#c85a17',
  /** The box that holds what the message is about. */
  cream: '#f5ebe0',
  font: "Georgia, 'Palatino', 'Times New Roman', serif",
  ink: '#4a4a4a',
  muted: '#8a8178',
  rule: '#e4dad0',
} as const;

const { Action, Callout, Details, Layout, link, paragraph, Subtitle, Title } =
  createLayout({
    accent: restaurant.accent,
    address: '25 rue de Lattre de Tassigny · 85710 La Garnache',
    box: restaurant.cream,
    button: restaurant.accent,
    edge: restaurant.accent,
    email: 'contact@lepetitsaintthomas.com',
    font: restaurant.font,
    // The images, served by the restaurant's own site from
    // packages/lpst-restaurant/public/email: an email client fetches them
    // when the message is opened, so they must stay at these addresses. PNGs
    // drawn at twice the size shown, because mail clients do not draw SVG.
    // LPST_EMAIL_IMAGES_RESTAURANT points previews at images not released
    // yet (a local server of public/email); unset, the emails use the
    // site's own.
    images: process.env['LPST_EMAIL_IMAGES_RESTAURANT'] ?? `${SITE}/email`,
    ink: restaurant.ink,
    logo: {
      alt: 'Le Petit Saint Thomas, restaurant',
      file: 'logo-restaurant.png',
      height: 62,
      width: 170,
    },
    muted: restaurant.muted,
    // The peach of the restaurant's newsletters.
    page: '#fdf0e6',
    phone: { label: '02 51 49 05 99', tel: '+33251490599' },
    rule: restaurant.rule,
    serif: restaurant.font,
    site: SITE,
    socials: [
      {
        file: 'facebook-rust.png',
        href: 'https://www.facebook.com/LePetitSaintThomas/',
        name: 'Facebook',
      },
      {
        file: 'instagram-rust.png',
        href: 'https://www.instagram.com/lepetitsaintthomas/',
        name: 'Instagram',
      },
      {
        file: 'tripadvisor-rust.png',
        href: 'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
        name: 'TripAdvisor',
      },
    ],
    titleColor: restaurant.accent,
    titleItalic: true,
    valuesItalic: true,
  });

export {
  Action,
  Callout,
  Details,
  link,
  paragraph,
  Layout as RestaurantLayout,
  Subtitle,
  Title,
};
