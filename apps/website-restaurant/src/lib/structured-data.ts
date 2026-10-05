// schema.org JSON-LD builders. The Restaurant node is the primary entity for
// the site (a FoodEstablishment/LocalBusiness subtype); WebSite ties the domain
// to it, and BreadcrumbList powers breadcrumb rich results on inner pages.
import { SITE_URL, SITE_NAME, toAbsoluteUrl } from '@/config/site';

export const RESTAURANT_ID = `${SITE_URL}/#restaurant`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

const DESCRIPTIONS = new Map<string, string>([
  [
    'en',
    'Michelin Bib Gourmand and Maître Restaurateur fine-dining restaurant in La Garnache, Vendée. 100% homemade cooking from local, seasonal produce, between Noirmoutier and Nantes.',
  ],
  [
    'fr',
    'Restaurant gastronomique BIB Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100% fait-maison, produits locaux et de saison, entre Noirmoutier et Nantes.',
  ],
]);

/** Enriched Restaurant entity, used as the canonical business node site-wide. */
export const restaurantSchema = (locale: string) => ({
  '@context': 'https://schema.org',
  '@id': RESTAURANT_ID,
  '@type': 'Restaurant',
  acceptsReservations: true,
  address: {
    '@type': 'PostalAddress',
    addressCountry: 'FR',
    addressLocality: 'La Garnache',
    addressRegion: 'Vendée',
    postalCode: '85710',
    streetAddress: '25 rue de Lattre de Tassigny',
  },
  areaServed: ['La Garnache', 'Challans', 'Noirmoutier', 'Nantes', 'Vendée'],
  // Real distinctions (also stated in the prose description) — structuring
  // them reinforces the entity's credibility/E-E-A-T for Google.
  award: ['Michelin Bib Gourmand', 'Maître Restaurateur'],
  currenciesAccepted: 'EUR',
  description: DESCRIPTIONS.get(locale) ?? DESCRIPTIONS.get('fr'),
  email: 'contact@lepetitsaintthomas.com',
  geo: {
    '@type': 'GeoCoordinates',
    latitude: 46.8895223,
    longitude: -1.8336858,
  },
  hasMap:
    'https://www.google.com/maps/search/?api=1&query=46.8895223,-1.8336858',
  hasMenu: toAbsoluteUrl('/menu'),
  image: [
    toAbsoluteUrl('/photos/restaurant/banner.jpg'),
    toAbsoluteUrl('/photos/restaurant/gallery-1.jpg'),
    toAbsoluteUrl('/photos/restaurant/gallery-2.jpg'),
  ],
  logo: toAbsoluteUrl('/logos/logo-orange.svg'),
  name: SITE_NAME,
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      closes: '13:45',
      dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Saturday'],
      opens: '12:15',
    },
    {
      '@type': 'OpeningHoursSpecification',
      closes: '21:00',
      dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Saturday'],
      opens: '19:30',
    },
    {
      '@type': 'OpeningHoursSpecification',
      closes: '13:45',
      dayOfWeek: 'Sunday',
      opens: '12:15',
    },
  ],
  paymentAccepted: 'Cash, Credit Card',
  priceRange: '€€€',
  sameAs: [
    'https://www.facebook.com/LePetitSaintThomas/',
    'https://www.instagram.com/lepetitsaintthomas/',
    'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
  ],
  servesCuisine: ['Française', 'Gastronomique'],
  telephone: '+33251490599',
  url: SITE_URL,
});

/** Site-level WebSite node, published by the restaurant entity. */
export const websiteSchema = (locale: string) => ({
  '@context': 'https://schema.org',
  '@id': WEBSITE_ID,
  '@type': 'WebSite',
  inLanguage: locale === 'en' ? 'en-GB' : 'fr-FR',
  name: SITE_NAME,
  publisher: { '@id': RESTAURANT_ID },
  url: SITE_URL,
});

/** BreadcrumbList from an ordered [{ name, url }] trail. */
export const breadcrumbSchema = (items: { name: string; url: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((item, i) => ({
    '@type': 'ListItem',
    item: item.url,
    name: item.name,
    position: i + 1,
  })),
});
