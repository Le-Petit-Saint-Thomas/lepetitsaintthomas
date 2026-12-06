import { getContent } from '@/content';
import { getBookingRatesData, getServicesMenuData } from '@/content/commercial';
import type { HousingOfferFact } from '@/content/commercial';

// Schema.org JSON-LD builders for Le Clos du Petit Saint Thomas (a 4★ gîte).
// The original site had no structured data at all — this adds LodgingBusiness,
// per-housing Accommodation, and FAQPage markup for rich results + AI search.

const BASE = 'https://leclosdupetitsaintthomas.com';

export const SISTER_RESTAURANT_ID =
  'https://lepetitsaintthomas.com/#restaurant';

export const SISTER_RESTAURANT_URL = 'https://lepetitsaintthomas.com/';

// Le Clos du Petit Saint Thomas, 16 Grand Rue, La Garnache (from Google Maps pin).
const GEO = { latitude: 46.8899023, longitude: -1.8312939 };

const FOUNDERS = [
  { '@type': 'Person', name: 'David Bourmaud' },
  { '@type': 'Person', name: 'Magali Bourmaud' },
];

// Verified external profiles & listings for Le Clos du Petit Saint Thomas.
// Add grandsgites.com, gitesxxl.fr, vendee-tourisme.com direct listing, and
// 1001salles.com / abcsalles.com URLs here once published.
const EXTERNAL_DIRECTORY_URLS = [
  'https://www.airbnb.fr/rooms/1233931439073531003',
  'https://www.airbnb.fr/rooms/1229577016384958156',
  'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-la-villa-arty/',
  'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-latelier-dartistes/',
  'https://www.petitfute.com/v28954-sallertaine-85300/c1166-hebergement/c1042-location/2143754-le-clos-du-petit-saint-thomas.html',
] as const;

const POSTAL_ADDRESS = {
  '@type': 'PostalAddress',
  addressCountry: 'FR',
  addressLocality: 'La Garnache',
  addressRegion: 'Vendée',
  postalCode: '85710',
  streetAddress: '16 Grand Rue',
} as const;

const AMENITIES = [
  'Finnish sauna',
  'Wood-fired Nordic bath',
  '150 m² enclosed patio',
  'WiFi',
  'Free parking',
  'Fully equipped kitchen',
];

const localeUrl = (locale: string, path = '') => {
  const prefix = locale === 'fr' ? '' : `/${locale}`;

  return `${BASE}${prefix}${path}`;
};

// Structured per-housing facts (the descriptions are prose; these are the machine-readable numbers).
const HOUSING_FACTS = new Map<
  string,
  { occupancy: number; bedrooms: number; bathrooms: number }
>([
  ['l-atelier-d-artistes', { bathrooms: 2, bedrooms: 2, occupancy: 7 }],
  ['la-villa-arty', { bathrooms: 5, bedrooms: 4, occupancy: 12 }],
  [
    'le-clos-du-petit-saint-thomas',
    { bathrooms: 7, bedrooms: 6, occupancy: 19 },
  ],
]);

/** Site-wide LodgingBusiness (rendered on every page via the locale layout). */
export const siteLodgingJsonLd = (locale: string, description: string) => {
  const c = getContent(locale);

  return {
    '@context': 'https://schema.org',
    '@id': `${BASE}/#lodging`,
    '@type': 'LodgingBusiness',
    address: POSTAL_ADDRESS,
    amenityFeature: AMENITIES.map((name) => ({
      '@type': 'LocationFeatureSpecification',
      name,
      value: true,
    })),
    areaServed: [
      'La Garnache',
      'Challans',
      'Saint-Jean-de-Monts',
      'Saint-Gilles-Croix-de-Vie',
      'Noirmoutier',
      'Puy du Fou',
      'Nantes',
      'Vendée',
    ],
    checkinTime: '15:00',
    checkoutTime: '10:00',
    // Reciprocal cross-domain entity link to sister MICHELIN Guide-selected restaurant.
    department: {
      '@id': SISTER_RESTAURANT_ID,
      '@type': 'Restaurant',
      name: 'Le Petit Saint Thomas',
      url: SISTER_RESTAURANT_URL,
    },
    description,
    email: c.contact.email.toLowerCase(),
    founder: FOUNDERS,
    geo: { '@type': 'GeoCoordinates', ...GEO },
    hasMap:
      'https://www.google.com/maps/search/?api=1&query=46.8899023,-1.8312939',
    image: `${BASE}/photos/home/banner.jpg`,
    maximumAttendeeCapacity: 19,
    name: 'Le Clos du Petit Saint Thomas',
    numberOfRooms: 6,
    petsAllowed: false,
    priceRange: '€€€',
    sameAs: [
      ...c.socialLinks.filter((l) => l.external).map((l) => l.href),
      ...EXTERNAL_DIRECTORY_URLS,
    ],
    starRating: { '@type': 'Rating', bestRating: '5', ratingValue: '4' },
    telephone: c.contact.phoneHref.replace('tel:', ''),
    url: localeUrl(locale),
  };
};

const toHousingOfferNode = (locale: string, offer: HousingOfferFact) => ({
  '@type': 'Offer',
  availability: 'https://schema.org/InStock',
  description: `${offer.rateSummary} ${offer.stayFormats}.`,
  eligibleQuantity: {
    '@type': 'QuantitativeValue',
    maxValue: offer.maxGuests,
    unitText: 'person',
  },
  name: offer.name,
  priceCurrency: 'EUR',
  priceSpecification: [
    {
      '@type': 'PriceSpecification',
      description:
        locale === 'en'
          ? 'Refundable security deposit (uncashed cheque)'
          : 'Dépôt de garantie restituable (chèque non encaissé)',
      name: locale === 'en' ? 'Security deposit' : 'Dépôt de garantie',
      price: offer.depositEur,
      priceCurrency: 'EUR',
    },
  ],
  url: localeUrl(locale, '/book'),
});

/** Per-housing Accommodation/LodgingBusiness for the /hebergements/[slug] pages. */
export const housingJsonLd = (locale: string, slug: string) => {
  const c = getContent(locale);
  const h = c.housingDetails[slug];

  if (!h) {
    return null;
  }

  const facts = HOUSING_FACTS.get(slug);
  const offer = getBookingRatesData(locale).offers.find((o) => o.slug === slug);

  const base = {
    '@context': 'https://schema.org',
    '@id': `${BASE}/hebergements/${slug}#lodging`,
    '@type': 'LodgingBusiness',
    address: POSTAL_ADDRESS,
    amenityFeature: AMENITIES.map((name) => ({
      '@type': 'LocationFeatureSpecification',
      name,
      value: true,
    })),
    checkinTime: '15:00',
    checkoutTime: '10:00',
    description: h.description,
    geo: { '@type': 'GeoCoordinates', ...GEO },
    image: `${BASE}${h.mainImage}`,
    makesOffer: offer ? toHousingOfferNode(locale, offer) : undefined,
    name: h.name,
    starRating: { '@type': 'Rating', bestRating: '5', ratingValue: '4' },
    telephone: c.contact.phoneHref.replace('tel:', ''),
    url: localeUrl(locale, `/hebergements/${slug}`),
  };

  if (!facts) {
    return base;
  }

  return {
    ...base,
    containsPlace: {
      '@type': 'Accommodation',
      numberOfBedrooms: facts.bedrooms,
      occupancy: {
        '@type': 'QuantitativeValue',
        maxValue: facts.occupancy,
        unitText: 'person',
      },
    },
    numberOfBathroomsTotal: facts.bathrooms,
    numberOfRooms: facts.bedrooms,
    petsAllowed: false,
  };
};

/** OfferCatalog JSON-LD for /book listing all 3 accommodations and stay terms. */
export const bookingOffersJsonLd = (locale: string) => {
  const catalog = getBookingRatesData(locale);

  return {
    '@context': 'https://schema.org',
    '@id': `${localeUrl(locale, '/book')}#offers`,
    '@type': 'OfferCatalog',
    itemListElement: catalog.offers.map((offer) =>
      toHousingOfferNode(locale, offer)
    ),
    name: catalog.compareHeading,
    url: localeUrl(locale, '/book'),
  };
};

/** OfferCatalog JSON-LD for /services listing all priced catering & wellness offers. */
export const servicesCatalogJsonLd = (locale: string) => {
  const catalog = getServicesMenuData(locale);

  return {
    '@context': 'https://schema.org',
    '@id': `${localeUrl(locale, '/services')}#catalog`,
    '@type': 'OfferCatalog',
    itemListElement: catalog.categories.flatMap((category) =>
      category.groups.flatMap((group) =>
        group.items.map((item) => ({
          '@type': 'Offer',
          description: item.detail,
          itemOffered: {
            '@type': 'Service',
            name: item.name,
            provider: { '@id': `${BASE}/#lodging` },
          },
          price:
            item.priceEur === undefined ? undefined : item.priceEur.toFixed(2),
          priceCurrency: 'EUR',
          url: `${localeUrl(locale, '/services')}#${category.id}`,
        }))
      )
    ),
    name: catalog.heading,
    url: localeUrl(locale, '/services'),
  };
};

/** WebSite entity, linked to the LodgingBusiness as publisher. */
export const websiteJsonLd = (locale: string) => ({
  '@context': 'https://schema.org',
  '@id': `${BASE}/#website`,
  '@type': 'WebSite',
  inLanguage: locale === 'fr' ? 'fr-FR' : 'en-GB',
  name: 'Le Clos du Petit Saint Thomas',
  publisher: { '@id': `${BASE}/#lodging` },
  url: localeUrl(locale),
});

/** FAQPage markup from the localized FAQ list. */
export const faqJsonLd = (locale: string) => {
  const c = getContent(locale);

  return customFaqJsonLd(c.faqs);
};

/** FAQPage markup from any custom list of Q&A items (used by intent pages). */
export const customFaqJsonLd = (
  items: readonly { readonly a: string; readonly q: string }[]
) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map((f) => ({
    '@type': 'Question',
    acceptedAnswer: { '@type': 'Answer', text: f.a },
    name: f.q,
  })),
});
