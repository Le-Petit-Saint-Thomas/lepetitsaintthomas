import { FC } from 'react';
import Head from 'next/head';
import { DEFAULT_OG_IMAGE, SITE_URL, toAbsoluteUrl } from '../../config/site';

// schema.org "Restaurant" structured data (JSON-LD). Lets Google show rich
// results — address, opening hours, reservation action — for the business.
// All values come from the site's own footer/contact information.
const restaurantSchema = {
  '@context': 'https://schema.org',
  '@type': 'Restaurant',
  name: 'Le Petit Saint Thomas',
  description:
    'Restaurant gastronomique BIB Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100% fait-maison, produits locaux et de saison.',
  image: toAbsoluteUrl(DEFAULT_OG_IMAGE),
  url: SITE_URL,
  telephone: '+33251490599',
  email: 'contact@lepetitsaintthomas.com',
  servesCuisine: 'Française',
  priceRange: '€€€',
  acceptsReservations: 'True',
  hasMenu: toAbsoluteUrl('/menu'),
  address: {
    '@type': 'PostalAddress',
    streetAddress: '25 rue de Lattre de Tassigny',
    addressLocality: 'La Garnache',
    postalCode: '85710',
    addressRegion: 'Vendée',
    addressCountry: 'FR',
  },
  geo: {
    '@type': 'GeoCoordinates',
    latitude: 46.8895223,
    longitude: -1.8336858,
  },
  openingHoursSpecification: [
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Saturday'],
      opens: '12:15',
      closes: '13:45',
    },
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Saturday'],
      opens: '19:30',
      closes: '21:00',
    },
    {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: 'Sunday',
      opens: '12:15',
      closes: '13:45',
    },
  ],
  sameAs: [
    'https://www.facebook.com/LePetitSaintThomas/',
    'https://www.instagram.com/lepetitsaintthomas/',
    'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
  ],
};

export const StructuredData: FC = () => (
  <Head>
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantSchema) }}
    />
  </Head>
);
