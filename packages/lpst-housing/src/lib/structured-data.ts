import { buildJsonLdGraph } from 'lpst-web-server/seo';
import type { JsonLdGraph, JsonLdNode } from 'lpst-web-server/seo';

import { getContent } from '@/content';
import { getServicesMenuData } from '@/content/commercial';
import { HOUSING_PRESS_REFERENCES } from '@/content/editorial';
import { getImageMeta } from '@/lib/image-manifest';
import type { PageSeoMetadata } from '@/lib/seo';

// Interconnected schema.org JSON-LD `@graph` builders for Le Clos du Petit Saint Thomas (4★ gîtes).
// Links Organization, LodgingBusiness, VacationRental, WebSite, WebPage, ImageObject,
// GeoCoordinates, BreadcrumbList, OfferCatalog, and FAQPage (strictly where visible Q&A exists).

const BASE = 'https://leclosdupetitsaintthomas.com';

export const ORGANIZATION_ID = `${BASE}/#organization`;
export const LOGO_ID = `${BASE}/#logo`;
export const ADDRESS_ID = `${BASE}/#address`;
export const GEO_ID = `${BASE}/#geo`;
export const LODGING_ID = `${BASE}/#lodging`;
export const WEBSITE_ID = `${BASE}/#website`;
export const FOUNDER_DAVID_ID = `${BASE}/#david-bourmaud`;
export const FOUNDER_MAGALI_ID = `${BASE}/#magali-bourmaud`;

export const SISTER_RESTAURANT_ID =
  'https://lepetitsaintthomas.com/#restaurant';

export const SISTER_RESTAURANT_URL = 'https://lepetitsaintthomas.com/';

// Le Clos du Petit Saint Thomas, 16 Grand Rue, La Garnache (from Google Maps pin).
export const GEO = { latitude: 46.8899023, longitude: -1.8312939 } as const;

const GEO_NODE: JsonLdNode = {
  '@id': GEO_ID,
  '@type': 'GeoCoordinates',
  latitude: GEO.latitude,
  longitude: GEO.longitude,
};

const founderNodes = (locale: string): readonly JsonLdNode[] => [
  {
    '@id': FOUNDER_DAVID_ID,
    '@type': 'Person',
    jobTitle: locale === 'en' ? 'Chef & Co-Owner' : 'Chef & co-propriétaire',
    name: 'David Bourmaud',
    sameAs: ['https://lepetitsaintthomas.com/#david-bourmaud'],
    worksFor: { '@id': LODGING_ID },
  },
  {
    '@id': FOUNDER_MAGALI_ID,
    '@type': 'Person',
    jobTitle: locale === 'en' ? 'Host & Co-Owner' : 'Hôtesse & co-propriétaire',
    name: 'Magali Bourmaud',
    sameAs: ['https://lepetitsaintthomas.com/#magali-bourmaud'],
    worksFor: { '@id': LODGING_ID },
  },
];

const FOUNDER_REFS: JsonLdNode[] = [
  { '@id': FOUNDER_DAVID_ID },
  { '@id': FOUNDER_MAGALI_ID },
];

// Verified external profiles & official tourism listings already referenced in the repo.
export const EXTERNAL_DIRECTORY_URLS = [
  'https://www.airbnb.fr/rooms/1233931439073531003',
  'https://www.airbnb.fr/rooms/1229577016384958156',
  'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-la-villa-arty/',
  'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-latelier-dartistes/',
  'https://www.vendee-tourisme.com/locations-et-gites-en-vendee/le-clos-du-petit-saint-thomas-latelier-dartistes/la-garnache/hlopdl085v51ywk2',
  'https://www.petitfute.com/v28954-sallertaine-85300/c1166-hebergement/c1042-location/2143754-le-clos-du-petit-saint-thomas.html',
] as const;

export { HOUSING_PRESS_REFERENCES } from '@/content/editorial';

const HOUSING_SAME_AS_BY_SLUG = new Map<string, readonly string[]>([
  [
    'la-villa-arty',
    [
      'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-la-villa-arty/',
    ],
  ],
  [
    'l-atelier-d-artistes',
    [
      'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-latelier-dartistes/',
      'https://www.vendee-tourisme.com/locations-et-gites-en-vendee/le-clos-du-petit-saint-thomas-latelier-dartistes/la-garnache/hlopdl085v51ywk2',
    ],
  ],
  [
    'le-clos-du-petit-saint-thomas',
    [
      'https://www.petitfute.com/v28954-sallertaine-85300/c1166-hebergement/c1042-location/2143754-le-clos-du-petit-saint-thomas.html',
    ],
  ],
]);

const POSTAL_ADDRESS: JsonLdNode = {
  '@id': ADDRESS_ID,
  '@type': 'PostalAddress',
  addressCountry: 'FR',
  addressLocality: 'La Garnache',
  addressRegion: 'Vendée',
  postalCode: '85710',
  streetAddress: '16 Grand Rue',
};

const AMENITIES_BY_LOCALE = {
  en: [
    'Finnish sauna',
    'Wood-fired Nordic bath',
    '150 m² enclosed patio',
    'WiFi',
    'Free parking',
    'Fully equipped kitchen',
  ],
  fr: [
    'Sauna finlandais',
    'Bain nordique chauffé au feu de bois',
    'Patio clos de 150 m²',
    'Wi-Fi',
    'Parking gratuit',
    'Cuisine équipée',
  ],
} as const;

export const localeUrl = (locale: string, path = ''): string => {
  const prefix = locale === 'fr' ? '' : `/${locale}`;
  const clean = path === '/' ? '' : path;

  return `${BASE}${prefix}${clean}`;
};

const toAbsoluteImage = (imagePath: string): string =>
  imagePath.startsWith('http://') || imagePath.startsWith('https://')
    ? imagePath
    : `${BASE}${imagePath.startsWith('/') ? '' : '/'}${imagePath}`;

export const imageObjectJsonLd = ({
  caption,
  id,
  imagePath,
}: {
  readonly caption: string;
  readonly id: string;
  readonly imagePath: string;
}): JsonLdNode => {
  const meta = getImageMeta(imagePath);
  const absoluteUrl = toAbsoluteImage(imagePath);

  const node: JsonLdNode = {
    '@id': id,
    '@type': 'ImageObject',
    caption,
    contentUrl: absoluteUrl,
    url: absoluteUrl,
  };

  if (meta) {
    node['width'] = meta.width;
    node['height'] = meta.height;
  }

  return node;
};

// Structured per-housing facts (the descriptions are prose; these are the machine-readable numbers).
export const HOUSING_FACTS = new Map<
  string,
  {
    readonly bathrooms: number;
    readonly bedrooms: number;
    readonly occupancy: number;
  }
>([
  ['l-atelier-d-artistes', { bathrooms: 2, bedrooms: 2, occupancy: 7 }],
  ['la-villa-arty', { bathrooms: 5, bedrooms: 4, occupancy: 12 }],
  [
    'le-clos-du-petit-saint-thomas',
    { bathrooms: 7, bedrooms: 6, occupancy: 19 },
  ],
]);

export const getEstateSameAs = (locale: string): string[] => {
  const c = getContent(locale);

  return [
    ...new Set([
      ...c.socialLinks.filter((l) => l.external).map((l) => l.href),
      ...EXTERNAL_DIRECTORY_URLS,
    ]),
  ];
};

const fragmentId = (canonicalUrl: string, fragment: string): string => {
  const parsed = new URL(canonicalUrl);
  const base =
    parsed.pathname === '/'
      ? `${parsed.origin}/`
      : `${parsed.origin}${parsed.pathname}`;

  return `${base}#${fragment}`;
};

const getLogoNode = (): JsonLdNode =>
  imageObjectJsonLd({
    caption: 'Le Clos du Petit Saint Thomas',
    id: LOGO_ID,
    imagePath: '/logos/logo-ink.png',
  });

/** Organization entity owning Le Clos du Petit Saint Thomas and linked to the sister restaurant. */
export const organizationJsonLd = (locale: string): JsonLdNode => {
  const c = getContent(locale);
  const telephone = c.contact.phoneHref.replace('tel:', '');
  const email = c.contact.email.toLowerCase();

  return {
    '@context': 'https://schema.org',
    '@id': ORGANIZATION_ID,
    '@type': 'Organization',
    address: { '@id': ADDRESS_ID },
    contactPoint: [
      {
        '@type': 'ContactPoint',
        availableLanguage: ['fr', 'en'],
        contactType: 'reservations',
        email,
        telephone,
      },
    ],
    email,
    founder: FOUNDER_REFS,
    knowsAbout: [
      '4-star heritage self-catering gîtes in La Garnache, Vendée',
      'Group accommodation up to 19 guests with 150 m² enclosed patio',
      'Finnish sauna and wood-fired Nordic bath retreats in Vendée',
      'Gastronomic stays paired with MICHELIN Guide-selected Le Petit Saint Thomas',
    ],
    logo: { '@id': LOGO_ID },
    name: 'Le Clos du Petit Saint Thomas',
    sameAs: getEstateSameAs(locale),
    subOrganization: [{ '@id': LODGING_ID }, { '@id': SISTER_RESTAURANT_ID }],
    telephone,
    url: BASE,
  };
};

/** Site-wide LodgingBusiness (rendered on every indexable page via BaseLayout). */
export const siteLodgingJsonLd = (
  locale: string,
  description: string
): JsonLdNode => {
  const c = getContent(locale);
  const amenities =
    locale === 'en' ? AMENITIES_BY_LOCALE.en : AMENITIES_BY_LOCALE.fr;
  const telephone = c.contact.phoneHref.replace('tel:', '');
  const email = c.contact.email.toLowerCase();

  return {
    '@context': 'https://schema.org',
    '@id': LODGING_ID,
    '@type': 'LodgingBusiness',
    additionalType: 'https://schema.org/LocalBusiness',
    address: { '@id': ADDRESS_ID },
    amenityFeature: amenities.map((name) => ({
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
    brand: { '@id': ORGANIZATION_ID },
    checkinTime: '15:00',
    checkoutTime: '10:00',
    contactPoint: [
      {
        '@type': 'ContactPoint',
        availableLanguage: ['fr', 'en'],
        contactType: 'reservations',
        email,
        telephone,
      },
    ],
    containsPlace: Object.entries(c.housingDetails).map(([slug, detail]) => {
      const facts = HOUSING_FACTS.get(slug);
      const summary: JsonLdNode = {
        '@type': 'Accommodation',
        identifier: slug,
        name: detail.name,
        url: localeUrl(locale, `/hebergements/${slug}`),
      };

      if (facts) {
        summary['numberOfBedrooms'] = facts.bedrooms;
        summary['numberOfBathroomsTotal'] = facts.bathrooms;
        summary['occupancy'] = {
          '@type': 'QuantitativeValue',
          maxValue: facts.occupancy,
          unitText: 'person',
          value: facts.occupancy,
        };
      }

      return summary;
    }),
    department: {
      '@id': SISTER_RESTAURANT_ID,
      '@type': 'Restaurant',
      name: 'Le Petit Saint Thomas',
      url: SISTER_RESTAURANT_URL,
    },
    description,
    email,
    founder: FOUNDER_REFS,
    geo: { '@id': GEO_ID },
    hasMap:
      'https://www.google.com/maps/search/?api=1&query=46.8899023,-1.8312939',
    image: `${BASE}/photos/home/banner.jpg`,
    logo: { '@id': LOGO_ID },
    maximumAttendeeCapacity: 19,
    name: 'Le Clos du Petit Saint Thomas',
    numberOfRooms: 6,
    parentOrganization: { '@id': ORGANIZATION_ID },
    petsAllowed: false,
    potentialAction: {
      '@type': 'ReserveAction',
      target: {
        '@type': 'EntryPoint',
        actionPlatform: [
          'https://schema.org/DesktopWebPlatform',
          'https://schema.org/MobileWebPlatform',
        ],
        urlTemplate: localeUrl(locale, '/book'),
      },
    },
    priceRange: '€€€',
    sameAs: getEstateSameAs(locale),
    starRating: { '@type': 'Rating', bestRating: '5', ratingValue: '4' },
    subjectOf: HOUSING_PRESS_REFERENCES.map((ref) => ({
      '@type': 'Article',
      name: ref.name,
      publisher: { '@type': 'Organization', name: ref.publisher },
      url: ref.url,
    })),
    telephone,
    url: localeUrl(locale),
  };
};

/** Per-housing VacationRental / LodgingBusiness node for `/hebergements/[slug]`. */
export const housingJsonLd = (
  locale: string,
  slug: string
): JsonLdNode | null => {
  const c = getContent(locale);

  if (!Object.hasOwn(c.housingDetails, slug)) {
    return null;
  }

  const h = c.housingDetails[slug];

  if (!h) {
    return null;
  }

  const facts = HOUSING_FACTS.get(slug);
  const baseAmenities =
    locale === 'en' ? AMENITIES_BY_LOCALE.en : AMENITIES_BY_LOCALE.fr;
  const amenityNames = [
    ...new Set([...h.amenities.map((a) => a.title), ...baseAmenities]),
  ];

  const galleryImageUrls = [
    toAbsoluteImage(h.mainImage),
    ...h.galleryImages.map((img) => toAbsoluteImage(img.src)),
  ];

  const housingSameAs = HOUSING_SAME_AS_BY_SLUG.get(slug);

  const base: JsonLdNode = {
    '@context': 'https://schema.org',
    '@id': `${BASE}/hebergements/${slug}#lodging`,
    '@type': ['VacationRental', 'LodgingBusiness'],
    address: { '@id': ADDRESS_ID },
    amenityFeature: amenityNames.map((name) => ({
      '@type': 'LocationFeatureSpecification',
      name,
      value: true,
    })),
    checkinTime: '15:00',
    checkoutTime: '10:00',
    containedInPlace: { '@id': LODGING_ID },
    description: h.description,
    geo: { '@id': GEO_ID },
    identifier: slug,
    image: [...new Set(galleryImageUrls)],
    latitude: GEO.latitude,
    longitude: GEO.longitude,
    name: h.name,
    petsAllowed: false,
    sameAs: housingSameAs ? [...housingSameAs] : undefined,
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
      amenityFeature: amenityNames.map((name) => ({
        '@type': 'LocationFeatureSpecification',
        name,
        value: true,
      })),
      numberOfBathroomsTotal: facts.bathrooms,
      numberOfBedrooms: facts.bedrooms,
      occupancy: {
        '@type': 'QuantitativeValue',
        maxValue: facts.occupancy,
        unitText: 'person',
        value: facts.occupancy,
      },
    },
    numberOfBathroomsTotal: facts.bathrooms,
    numberOfRooms: facts.bedrooms,
  };
};

/** OfferCatalog JSON-LD for /services listing all priced catering & wellness offers. */
export const servicesCatalogJsonLd = (locale: string): JsonLdNode => {
  const catalog = getServicesMenuData(locale);
  const pageUrl = localeUrl(locale, '/services');

  return {
    '@context': 'https://schema.org',
    '@id': `${pageUrl}#catalog`,
    '@type': 'OfferCatalog',
    itemListElement: catalog.categories.flatMap((category) =>
      category.groups.flatMap((group) =>
        group.items.map((item) => {
          const offer: JsonLdNode = {
            '@type': 'Offer',
            description: item.detail,
            itemOffered: {
              '@type': 'Service',
              name: item.name,
              provider: { '@id': LODGING_ID },
            },
            url: `${pageUrl}#${category.id}`,
          };

          if (item.priceEur !== undefined) {
            offer['price'] = item.priceEur.toFixed(2);
            offer['priceCurrency'] = 'EUR';
          }

          return offer;
        })
      )
    ),
    name: catalog.heading,
    url: pageUrl,
  };
};

/** WebSite entity, linked to the Organization and LodgingBusiness. */
export const websiteJsonLd = (locale: string): JsonLdNode => ({
  '@context': 'https://schema.org',
  '@id': WEBSITE_ID,
  '@type': 'WebSite',
  about: { '@id': LODGING_ID },
  inLanguage: locale === 'en' ? 'en' : 'fr',
  name: 'Le Clos du Petit Saint Thomas',
  publisher: { '@id': ORGANIZATION_ID },
  url: BASE,
});

/** BreadcrumbList node with stable `@id`. */
export const breadcrumbJsonLd = (
  items: readonly { readonly name: string; readonly url: string }[],
  id?: string
): JsonLdNode => {
  const node: JsonLdNode = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      item: item.url,
      name: item.name,
      position: idx + 1,
    })),
  };

  if (id) {
    node['@id'] = id;
  }

  return node;
};

/** FAQPage markup from the localized FAQ list (only render on pages displaying FAQs). */
export const faqJsonLd = (
  locale: string,
  id?: string,
  pageId?: string
): JsonLdNode => {
  const c = getContent(locale);

  return customFaqJsonLd(c.faqs, id, pageId);
};

/** FAQPage markup from any custom list of visible Q&A items (used by intent & itinerary pages). */
export const customFaqJsonLd = (
  items: readonly { readonly a: string; readonly q: string }[],
  id?: string,
  pageId?: string
): JsonLdNode => {
  const node: JsonLdNode = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({
      '@type': 'Question',
      acceptedAnswer: { '@type': 'Answer', text: f.a },
      name: f.q,
    })),
  };

  if (id) {
    node['@id'] = id;
  }

  if (pageId) {
    node['isPartOf'] = { '@id': pageId };
  }

  return node;
};

/** Editorial Article node for housing intent & Vendée itinerary guides. */
export const guideArticleJsonLd = ({
  canonicalUrl,
  description,
  headline,
  locale,
}: {
  readonly canonicalUrl: string;
  readonly description: string;
  readonly headline: string;
  readonly locale: string;
}): JsonLdNode => ({
  '@context': 'https://schema.org',
  '@id': `${canonicalUrl}#article`,
  '@type': 'Article',
  about: { '@id': LODGING_ID },
  author: { '@id': ORGANIZATION_ID },
  description,
  headline,
  image: { '@id': `${canonicalUrl}#primaryimage` },
  inLanguage: locale === 'en' ? 'en' : 'fr',
  mainEntityOfPage: { '@id': `${canonicalUrl}#webpage` },
  publisher: { '@id': ORGANIZATION_ID },
  url: canonicalUrl,
});

export interface HousingPageGraphOptions {
  readonly aboutId?: string;
  readonly breadcrumbs?: readonly {
    readonly name: string;
    readonly url: string;
  }[];
  readonly extraNodes?: readonly (JsonLdNode | null | undefined)[];
  readonly locale: string;
  readonly pageMainEntity?: JsonLdNode;
  readonly pageType?:
    | 'WebPage'
    | 'AboutPage'
    | 'ContactPage'
    | 'CollectionPage'
    | 'ImageGallery';
  readonly seo: PageSeoMetadata;
  readonly siteDescription: string;
}

/**
 * Builds a single interconnected Schema.org `@graph` for every indexable page
 * on leclosdupetitsaintthomas.com via stable `@id` URIs.
 */
export const buildHousingGraph = ({
  aboutId = LODGING_ID,
  breadcrumbs,
  extraNodes = [],
  locale,
  pageMainEntity,
  pageType = 'WebPage',
  seo,
  siteDescription,
}: HousingPageGraphOptions): JsonLdGraph => {
  const webpageId = fragmentId(seo.canonical, 'webpage');
  const primaryImageId = fragmentId(seo.canonical, 'primaryimage');
  const breadcrumbId = fragmentId(seo.canonical, 'breadcrumb');

  const resolvedBreadcrumbs =
    breadcrumbs && breadcrumbs.length > 0
      ? breadcrumbs
      : [
          {
            name: locale === 'en' ? 'Home' : 'Accueil',
            url: localeUrl(locale),
          },
        ];

  const primaryImageNode = imageObjectJsonLd({
    caption: seo.imageAlt,
    id: primaryImageId,
    imagePath: seo.imagePath,
  });

  const breadcrumbNode = breadcrumbJsonLd(resolvedBreadcrumbs, breadcrumbId);

  const webPageNode: JsonLdNode = {
    '@id': webpageId,
    '@type': pageType,
    about: { '@id': aboutId },
    breadcrumb: { '@id': breadcrumbId },
    description: seo.description,
    inLanguage: locale === 'en' ? 'en' : 'fr',
    isPartOf: { '@id': WEBSITE_ID },
    name: seo.title,
    primaryImageOfPage: { '@id': primaryImageId },
    url: seo.canonical,
  };

  if (pageMainEntity) {
    webPageNode['mainEntity'] = pageMainEntity;
  }

  return buildJsonLdGraph([
    organizationJsonLd(locale),
    ...founderNodes(locale),
    POSTAL_ADDRESS,
    GEO_NODE,
    getLogoNode(),
    siteLodgingJsonLd(locale, siteDescription),
    websiteJsonLd(locale),
    primaryImageNode,
    breadcrumbNode,
    webPageNode,
    ...extraNodes,
  ]);
};
