// schema.org JSON-LD builders. The Restaurant node is the primary entity for
// the site (a FoodEstablishment/LocalBusiness subtype); WebSite ties the domain
// to it, and BreadcrumbList powers breadcrumb rich results on inner pages.
import { localizedUrl } from '@/config/seo';
import { SITE_URL, SITE_NAME, toAbsoluteUrl } from '@/config/site';
import { getRestaurantMenuData, getTakeawayMenuData } from '@/content/menus';
import type { MenuCourseSection } from '@/content/menus';

export const RESTAURANT_ID = `${SITE_URL}/#restaurant`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export const SISTER_LODGING_ID =
  'https://leclosdupetitsaintthomas.com/#lodging';

export const SISTER_LODGING_URL = 'https://leclosdupetitsaintthomas.com/';

const FOUNDERS = [
  { '@type': 'Person', name: 'David Bourmaud' },
  { '@type': 'Person', name: 'Magali Bourmaud' },
];

const DESCRIPTIONS = new Map<string, string>([
  [
    'en',
    'MICHELIN Guide-selected and Maître Restaurateur fine-dining restaurant in La Garnache, Vendée. 100% homemade cooking from local, seasonal produce, between Challans, Noirmoutier and Nantes. Run by David & Magali Bourmaud since 2001.',
  ],
  [
    'fr',
    'Restaurant gastronomique sélectionné au Guide Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100 % fait-maison, produits locaux et de saison, entre Challans, Noirmoutier et Nantes. Tenu par David & Magali Bourmaud depuis 2001.',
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
  areaServed: [
    'La Garnache',
    'Challans',
    'Saint-Jean-de-Monts',
    'Saint-Gilles-Croix-de-Vie',
    'Noirmoutier',
    'Nantes',
    'Vendée',
    'Loire-Atlantique',
  ],
  // Real distinctions (also stated in the prose description) — structuring
  // them reinforces the entity's credibility/E-E-A-T for Google.
  award: ['MICHELIN Guide Selected', 'Maître Restaurateur'],
  currenciesAccepted: 'EUR',
  // Reciprocal cross-domain entity link to sister heritage gîtes Le Clos.
  department: {
    '@id': SISTER_LODGING_ID,
    '@type': 'LodgingBusiness',
    name: 'Le Clos du Petit Saint Thomas',
    url: SISTER_LODGING_URL,
  },
  description: DESCRIPTIONS.get(locale) ?? DESCRIPTIONS.get('fr'),
  email: 'contact@lepetitsaintthomas.com',
  founder: FOUNDERS,
  foundingDate: '2001',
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
  paymentAccepted: 'Cash, Credit Card, Bank Transfer, Cheque, Chèques-Vacances',
  priceRange: '€€€',
  sameAs: [
    'https://www.facebook.com/LePetitSaintThomas/',
    'https://www.instagram.com/lepetitsaintthomas/',
    'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
    'https://guide.michelin.com/fr/fr/pays-de-la-loire/la-garnache/restaurant/le-petit-st-thomas',
    'https://fr.gaultmillau.com/en/restaurants/le-petit-saint-thomas-restaurant',
    'https://www.petitfute.com/v28776-la-garnache-85710/c1165-restaurants/c4-cuisine-francaise/272621-le-petit-saint-thomas.html',
    'https://www.mariages.net/traiteur-mariage/le-petit-saint-thomas--e255239',
    'https://www.vendee-tourisme.com/le-petit-saint-thomas/la-garnache/respdl085v503gs5',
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

const toOfferNode = (price: number | undefined) =>
  price === undefined
    ? undefined
    : {
        '@type': 'Offer',
        price: price.toFixed(2),
        priceCurrency: 'EUR',
      };

const toMenuItemNode = (dish: MenuCourseSection['items'][number]) => ({
  '@type': 'MenuItem',
  description: dish.description,
  name: dish.name,
  offers: toOfferNode(dish.price),
});

const toMenuSectionNode = (section: MenuCourseSection) => ({
  '@type': 'MenuSection',
  description: section.description,
  hasMenuItem: section.items.map(toMenuItemNode),
  name: section.name,
  offers: toOfferNode(section.price),
});

/** Schema.org Menu / MenuSection / MenuItem node for /menu. */
export const menuSchema = (locale: string) => {
  const catalog = getRestaurantMenuData(locale);

  return {
    '@context': 'https://schema.org',
    '@id': `${localizedUrl(locale, '/menu')}#menu`,
    '@type': 'Menu',
    hasMenuSection: [
      ...catalog.setMenus.map(toMenuSectionNode),
      ...catalog.aLaCarteSections.map(toMenuSectionNode),
    ],
    inLanguage: locale === 'en' ? 'en-GB' : 'fr-FR',
    mainEntityOfPage: localizedUrl(locale, '/menu'),
    name:
      locale === 'en'
        ? 'Seasonal Menu — Le Petit Saint Thomas'
        : 'La Carte de saison — Le Petit Saint Thomas',
    url: localizedUrl(locale, '/menu'),
  };
};

/** Schema.org Menu / MenuSection / MenuItem node for /takeaway. */
export const takeawayMenuSchema = (locale: string) => {
  const catalog = getTakeawayMenuData(locale);

  return {
    '@context': 'https://schema.org',
    '@id': `${localizedUrl(locale, '/takeaway')}#menu`,
    '@type': 'Menu',
    hasMenuSection: [
      ...catalog.regularSections.map(toMenuSectionNode),
      ...catalog.festiveSections.map(toMenuSectionNode),
    ],
    inLanguage: locale === 'en' ? 'en-GB' : 'fr-FR',
    mainEntityOfPage: localizedUrl(locale, '/takeaway'),
    name:
      locale === 'en'
        ? 'Takeaway Menu — Le Petit Saint Thomas'
        : 'Plats à emporter — Le Petit Saint Thomas',
    url: localizedUrl(locale, '/takeaway'),
  };
};

/** FAQPage node from a list of question/answer pairs. */
export const faqPageSchema = (
  items: readonly { readonly a: string; readonly q: string }[]
) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map((item) => ({
    '@type': 'Question',
    acceptedAnswer: {
      '@type': 'Answer',
      text: item.a,
    },
    name: item.q,
  })),
});
