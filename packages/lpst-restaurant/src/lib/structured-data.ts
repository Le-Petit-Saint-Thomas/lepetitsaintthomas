// Interconnected schema.org JSON-LD `@graph` builders for lepetitsaintthomas.com.
// Every field is derived strictly from existing localized site source content:
// Organization + Restaurant/LocalBusiness + WebSite + WebPage + ImageObject +
// GeoCoordinates + BreadcrumbList + AmenityFeature + Menu/OfferCatalog + FAQPage
// (only on routes that visibly render Q&A).
import { buildJsonLdGraph } from 'lpst-web-server/seo';
import type { JsonLdGraph, JsonLdNode } from 'lpst-web-server/seo';

import { localizedUrl } from '@/config/seo';
import type { RestaurantSeoMetadata } from '@/config/seo';
import { SITE_NAME, SITE_URL, toAbsoluteUrl } from '@/config/site';
import {
  RESTAURANT_OPENING_HOURS,
  RESTAURANT_PRESS_REFERENCES,
} from '@/content/editorial';
import { getMessages } from '@/i18n/catalog';
import { getImageMeta } from '@/lib/image-manifest';

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const LOGO_ID = `${SITE_URL}/#logo`;
export const ADDRESS_ID = `${SITE_URL}/#address`;
export const GEO_ID = `${SITE_URL}/#geo`;
export const RESTAURANT_ID = `${SITE_URL}/#restaurant`;
export const WEBSITE_ID = `${SITE_URL}/#website`;
export const FOUNDER_DAVID_ID = `${SITE_URL}/#david-bourmaud`;
export const FOUNDER_MAGALI_ID = `${SITE_URL}/#magali-bourmaud`;

export const SISTER_LODGING_ID =
  'https://leclosdupetitsaintthomas.com/#lodging';

export const SISTER_LODGING_URL = 'https://leclosdupetitsaintthomas.com/';

export const RESTAURANT_CONTACT = {
  bookingsEmail: 'reservationssaintthomas@gmail.com',
  email: 'contact@lepetitsaintthomas.com',
  geo: { latitude: 46.8895223, longitude: -1.8336858 },
  locality: 'La Garnache',
  phoneDisplay: '+33 2 51 49 05 99',
  phoneE164: '+33251490599',
  phoneNational: '02 51 49 05 99',
  postalCode: '85710',
  region: 'Vendée',
  streetAddress: '25 rue de Lattre de Tassigny',
} as const;

export {
  RESTAURANT_OPENING_HOURS,
  RESTAURANT_PRESS_REFERENCES,
} from '@/content/editorial';
export type { PressReference } from '@/content/editorial';

const founderNodes = (locale: string): readonly JsonLdNode[] => [
  {
    '@id': FOUNDER_DAVID_ID,
    '@type': 'Person',
    jobTitle:
      locale === 'en' ? 'Chef & Co-Owner' : 'Chef de cuisine & co-gérant',
    name: 'David Bourmaud',
    sameAs: ['https://leclosdupetitsaintthomas.com/#david-bourmaud'],
    worksFor: { '@id': RESTAURANT_ID },
  },
  {
    '@id': FOUNDER_MAGALI_ID,
    '@type': 'Person',
    jobTitle:
      locale === 'en'
        ? 'Host, Wine Curator & Co-Owner'
        : 'Accueil, sommellerie & co-gérante',
    name: 'Magali Bourmaud',
    sameAs: ['https://leclosdupetitsaintthomas.com/#magali-bourmaud'],
    worksFor: { '@id': RESTAURANT_ID },
  },
];

const FOUNDER_REFS: JsonLdNode[] = [
  { '@id': FOUNDER_DAVID_ID },
  { '@id': FOUNDER_MAGALI_ID },
];

const POSTAL_ADDRESS: JsonLdNode = {
  '@id': ADDRESS_ID,
  '@type': 'PostalAddress',
  addressCountry: 'FR',
  addressLocality: RESTAURANT_CONTACT.locality,
  addressRegion: RESTAURANT_CONTACT.region,
  postalCode: RESTAURANT_CONTACT.postalCode,
  streetAddress: RESTAURANT_CONTACT.streetAddress,
};

const GEO_COORDINATES: JsonLdNode = {
  '@id': GEO_ID,
  '@type': 'GeoCoordinates',
  latitude: RESTAURANT_CONTACT.geo.latitude,
  longitude: RESTAURANT_CONTACT.geo.longitude,
};

export const RESTAURANT_SAME_AS_URLS = [
  'https://www.facebook.com/LePetitSaintThomas/',
  'https://www.instagram.com/lepetitsaintthomas/',
  'https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html',
  'https://guide.michelin.com/fr/fr/pays-de-la-loire/la-garnache/restaurant/le-petit-st-thomas',
  'https://fr.gaultmillau.com/en/restaurants/le-petit-saint-thomas-restaurant',
  'https://www.petitfute.com/v28776-la-garnache-85710/c1165-restaurants/c4-cuisine-francaise/272621-le-petit-saint-thomas.html',
  'https://www.mariages.net/traiteur-mariage/le-petit-saint-thomas--e255239',
  'https://www.vendee-tourisme.com/le-petit-saint-thomas/la-garnache/respdl085v503gs5',
] as const;

const SAME_AS_URLS: string[] = [...RESTAURANT_SAME_AS_URLS];

const CONTACT_POINT: JsonLdNode = {
  '@type': 'ContactPoint',
  availableLanguage: ['fr', 'en'],
  contactType: 'reservations',
  email: RESTAURANT_CONTACT.bookingsEmail,
  telephone: RESTAURANT_CONTACT.phoneE164,
};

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

export const imageObjectSchema = ({
  caption,
  id,
  imagePath,
}: {
  readonly caption: string;
  readonly id: string;
  readonly imagePath: string;
}): JsonLdNode => {
  const meta = getImageMeta(imagePath);
  const absoluteUrl = toAbsoluteUrl(imagePath);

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

const fragmentId = (canonicalUrl: string, fragment: string): string => {
  const parsed = new URL(canonicalUrl);
  const base =
    parsed.pathname === '/'
      ? `${parsed.origin}/`
      : `${parsed.origin}${parsed.pathname}`;

  return `${base}#${fragment}`;
};

const getLogoNode = (): JsonLdNode =>
  imageObjectSchema({
    caption: SITE_NAME,
    id: LOGO_ID,
    imagePath: '/email/logo.png',
  });

const getRestaurantAmenities = (locale: string): JsonLdNode[] => {
  const {
    restaurant: { rooms },
  } = getMessages(locale === 'en' ? 'en' : 'fr');

  return [rooms.room, rooms.veranda, rooms.terrace].map((name) => ({
    '@type': 'LocationFeatureSpecification',
    name,
    value: true,
  }));
};

/** Organization node publishing the website and owning the restaurant & sister lodging. */
export const organizationSchema = (): JsonLdNode => ({
  '@context': 'https://schema.org',
  '@id': ORGANIZATION_ID,
  '@type': 'Organization',
  address: { '@id': ADDRESS_ID },
  contactPoint: [CONTACT_POINT],
  email: RESTAURANT_CONTACT.email,
  founder: FOUNDER_REFS,
  foundingDate: '2001',
  knowsAbout: [
    'French gastronomy',
    'Maître Restaurateur 100% homemade seasonal cuisine',
    'Wedding and corporate catering in Vendée and Loire-Atlantique',
    'Vendée local organic produce and Atlantic seafood',
  ],
  logo: { '@id': LOGO_ID },
  name: SITE_NAME,
  sameAs: SAME_AS_URLS,
  subOrganization: [{ '@id': RESTAURANT_ID }, { '@id': SISTER_LODGING_ID }],
  telephone: RESTAURANT_CONTACT.phoneE164,
  url: SITE_URL,
});

/** Enriched Restaurant entity, used as the canonical business node site-wide. */
export const restaurantSchema = (locale: string): JsonLdNode => ({
  '@context': 'https://schema.org',
  '@id': RESTAURANT_ID,
  '@type': 'Restaurant',
  acceptsReservations: localizedUrl(locale, '/booking'),
  additionalType: 'https://schema.org/LocalBusiness',
  address: POSTAL_ADDRESS,
  amenityFeature: getRestaurantAmenities(locale),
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
  award: ['MICHELIN Guide Selected', 'Maître Restaurateur'],
  brand: { '@id': ORGANIZATION_ID },
  contactPoint: [CONTACT_POINT],
  currenciesAccepted: 'EUR',
  department: {
    '@id': SISTER_LODGING_ID,
    '@type': 'LodgingBusiness',
    name: 'Le Clos du Petit Saint Thomas',
    url: SISTER_LODGING_URL,
  },
  description: DESCRIPTIONS.get(locale) ?? DESCRIPTIONS.get('fr'),
  email: RESTAURANT_CONTACT.email,
  founder: FOUNDER_REFS,
  foundingDate: '2001',
  geo: GEO_COORDINATES,
  hasMap:
    'https://www.google.com/maps/search/?api=1&query=46.8895223,-1.8336858',
  hasMenu: localizedUrl(locale, '/menu'),
  image: [
    toAbsoluteUrl('/photos/restaurant/banner.jpg'),
    toAbsoluteUrl('/photos/restaurant/gallery-1.jpg'),
    toAbsoluteUrl('/photos/restaurant/gallery-2.jpg'),
  ],
  logo: { '@id': LOGO_ID },
  name: SITE_NAME,
  openingHoursSpecification: RESTAURANT_OPENING_HOURS.map((slot) => ({
    '@type': 'OpeningHoursSpecification',
    closes: slot.closes,
    dayOfWeek:
      slot.dayOfWeek.length === 1 ? slot.dayOfWeek[0] : [...slot.dayOfWeek],
    opens: slot.opens,
  })),
  parentOrganization: { '@id': ORGANIZATION_ID },
  paymentAccepted: 'Cash, Credit Card, Bank Transfer, Cheque, Chèques-Vacances',
  potentialAction: {
    '@type': 'ReserveAction',
    target: {
      '@type': 'EntryPoint',
      actionPlatform: [
        'https://schema.org/DesktopWebPlatform',
        'https://schema.org/MobileWebPlatform',
      ],
      urlTemplate: localizedUrl(locale, '/booking'),
    },
  },
  priceRange: '€€€',
  sameAs: SAME_AS_URLS,
  servesCuisine: ['Française', 'Gastronomique'],
  subjectOf: RESTAURANT_PRESS_REFERENCES.map((ref) => ({
    '@type': 'CreativeWork',
    name: ref.name,
    publisher: { '@type': 'Organization', name: ref.publisher },
    url: ref.url,
  })),
  telephone: RESTAURANT_CONTACT.phoneE164,
  url: SITE_URL,
});

/** Site-level WebSite node, published by the organization and about the restaurant entity. */
export const websiteSchema = (locale: string): JsonLdNode => ({
  '@context': 'https://schema.org',
  '@id': WEBSITE_ID,
  '@type': 'WebSite',
  about: { '@id': RESTAURANT_ID },
  inLanguage: locale === 'en' ? 'en' : 'fr',
  name: SITE_NAME,
  publisher: { '@id': ORGANIZATION_ID },
  url: SITE_URL,
});

/** BreadcrumbList from an ordered [{ name, url }] trail. */
export const breadcrumbSchema = (
  items: readonly { readonly name: string; readonly url: string }[],
  id?: string
): JsonLdNode => {
  const node: JsonLdNode = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      item: item.url,
      name: item.name,
      position: i + 1,
    })),
  };

  if (id) {
    node['@id'] = id;
  }

  return node;
};

const parseEuroPrice = (label: string): number | undefined => {
  const match = /\d+(?:[.,]\d{1,2})?/u.exec(label);

  if (!match) {
    return undefined;
  }

  const parsed = Number(match[0].replace(',', '.'));

  return Number.isFinite(parsed) ? parsed : undefined;
};

/** OfferCatalog for /offer derived strictly from localized `offer.coffrets` messages. */
export const giftOfferCatalogSchema = (locale: string): JsonLdNode => {
  const resolvedLocale = locale === 'en' ? 'en' : 'fr';
  const offerMessages = getMessages(resolvedLocale).offer;
  const pageUrl = localizedUrl(resolvedLocale, '/offer');

  const fixedKeys = ['saintThomas', 'maraichin', 'decouverte'] as const;

  const fixedOffers: JsonLdNode[] = fixedKeys.map((key) => {
    const box = offerMessages.coffrets[key];
    const price = parseEuroPrice(box.price);
    const description = box.items
      .map((item) =>
        'detail' in item && item.detail
          ? `${item.title} (${item.detail})`
          : item.title
      )
      .join(' · ');

    const offerNode: JsonLdNode = {
      '@type': 'Offer',
      description,
      itemOffered: {
        '@type': 'Product',
        description,
        name: box.name,
      },
      name: box.name,
      seller: { '@id': RESTAURANT_ID },
      url: pageUrl,
    };

    if (price !== undefined) {
      offerNode['price'] = price.toFixed(2);
      offerNode['priceCurrency'] = 'EUR';
    }

    return offerNode;
  });

  const bespoke = offerMessages.coffrets.surMesure;
  const bespokeOffer: JsonLdNode = {
    '@type': 'Offer',
    description: bespoke.description,
    itemOffered: {
      '@type': 'Product',
      description: bespoke.description,
      name: bespoke.name,
    },
    name: bespoke.name,
    seller: { '@id': RESTAURANT_ID },
    url: pageUrl,
  };

  return {
    '@context': 'https://schema.org',
    '@id': `${pageUrl}#offers`,
    '@type': 'OfferCatalog',
    itemListElement: [...fixedOffers, bespokeOffer],
    name: offerMessages.header.title,
    url: pageUrl,
  };
};

/** OfferCatalog for /catering derived strictly from localized `catering` messages. */
export const cateringOfferCatalogSchema = (locale: string): JsonLdNode => {
  const resolvedLocale = locale === 'en' ? 'en' : 'fr';
  const { catering } = getMessages(resolvedLocale);
  const pageUrl = localizedUrl(resolvedLocale, '/catering');

  const services = [
    { description: catering.wedding.p1, name: catering.wedding.title },
    { description: catering.private.p1, name: catering.private.title },
    { description: catering.business.p1, name: catering.business.title },
    { description: catering.takeaway.p1, name: catering.takeaway.title },
  ];

  return {
    '@context': 'https://schema.org',
    '@id': `${pageUrl}#catering-offers`,
    '@type': 'OfferCatalog',
    itemListElement: services.map((service) => ({
      '@type': 'Offer',
      itemOffered: {
        '@type': 'Service',
        description: service.description,
        name: service.name,
        provider: { '@id': RESTAURANT_ID },
      },
      seller: { '@id': RESTAURANT_ID },
      url: pageUrl,
    })),
    name: catering.hero.title,
    url: pageUrl,
  };
};

/** FAQPage node from a list of visible question/answer pairs. */
export const faqPageSchema = (
  items: readonly { readonly a: string; readonly q: string }[],
  id?: string,
  pageId?: string
): JsonLdNode => {
  const node: JsonLdNode = {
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
  };

  if (id) {
    node['@id'] = id;
  }

  if (pageId) {
    node['isPartOf'] = { '@id': pageId };
  }

  return node;
};

/** Editorial Article node for restaurant intent & synergy guides. */
export const guideArticleSchema = ({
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
  about: { '@id': RESTAURANT_ID },
  author: { '@id': ORGANIZATION_ID },
  description,
  headline,
  image: { '@id': `${canonicalUrl}#primaryimage` },
  inLanguage: locale === 'en' ? 'en' : 'fr',
  mainEntityOfPage: { '@id': `${canonicalUrl}#webpage` },
  publisher: { '@id': ORGANIZATION_ID },
  url: canonicalUrl,
});

export interface RestaurantPageGraphOptions {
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
    | 'CollectionPage';
  readonly seo: RestaurantSeoMetadata;
}

/**
 * Builds a single interconnected Schema.org `@graph` linking Organization,
 * Restaurant/LocalBusiness, WebSite, WebPage, primary ImageObject,
 * BreadcrumbList, and page-specific nodes via stable `@id` URIs.
 */
export const buildRestaurantGraph = ({
  breadcrumbs,
  extraNodes = [],
  locale,
  pageMainEntity,
  pageType = 'WebPage',
  seo,
}: RestaurantPageGraphOptions): JsonLdGraph => {
  const webpageId = fragmentId(seo.canonical, 'webpage');
  const primaryImageId = fragmentId(seo.canonical, 'primaryimage');
  const breadcrumbId = fragmentId(seo.canonical, 'breadcrumb');

  const resolvedBreadcrumbs =
    breadcrumbs && breadcrumbs.length > 0
      ? breadcrumbs
      : [{ name: SITE_NAME, url: localizedUrl(locale, '/') }];

  const primaryImageNode = imageObjectSchema({
    caption: seo.imageAlt,
    id: primaryImageId,
    imagePath: seo.imagePath,
  });

  const breadcrumbNode = breadcrumbSchema(resolvedBreadcrumbs, breadcrumbId);

  const webPageNode: JsonLdNode = {
    '@id': webpageId,
    '@type': pageType,
    about: { '@id': RESTAURANT_ID },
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
    organizationSchema(),
    ...founderNodes(locale),
    getLogoNode(),
    restaurantSchema(locale),
    websiteSchema(locale),
    primaryImageNode,
    breadcrumbNode,
    webPageNode,
    ...extraNodes,
  ]);
};
