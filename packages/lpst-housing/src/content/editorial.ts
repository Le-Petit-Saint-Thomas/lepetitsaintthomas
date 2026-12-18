import type { Locale } from '@/i18n/routing';
import { SITE_BASE, SITE_NAME } from '@/lib/seo';

export interface SpotlightLogoEntry {
  readonly height: number;
  readonly href: string;
  readonly isPressArticle?: boolean;
  readonly label: string;
  readonly referenceTitle?: string;
  readonly src: string;
  readonly width: number;
}

/**
 * Single source of truth for press & tourism spotlight links shown on `/about`,
 * emitted in JSON-LD `subjectOf`, and rendered in `/about.md`.
 */
export const HOUSING_SPOTLIGHT_LOGOS: readonly SpotlightLogoEntry[] = [
  {
    height: 1228,
    href: '/docs/parution-elle.pdf',
    isPressArticle: true,
    label: 'ELLE',
    referenceTitle: 'Parution ELLE — Le Clos du Petit Saint Thomas',
    src: '/images/about/spotlight/elle.svg',
    width: 3000,
  },
  {
    height: 51,
    href: 'https://adresses-incontournables.madame.lefigaro.fr/besoin-evasion/clos-du-petit-saint-thomas/',
    isPressArticle: true,
    label: 'Madame Figaro',
    referenceTitle: 'Le Clos du Petit Saint Thomas — Adresses Incontournables',
    src: '/images/about/spotlight/madame-figaro.svg',
    width: 200,
  },
  {
    height: 545,
    href: 'https://www.vendee-tourisme.com/locations-et-gites-en-vendee/le-clos-du-petit-saint-thomas-latelier-dartistes/la-garnache/hlopdl085v51ywk2',
    label: 'En Vendée',
    referenceTitle: 'En Vendée — Vendée Tourisme',
    src: '/images/about/spotlight/en-vendee.png',
    width: 790,
  },
  {
    height: 64,
    href: 'https://www.gochallansgois.fr/hebergements-locatifs/le-clos-du-petit-saint-thomas-la-villa-arty/',
    label: 'Go Challans Gois',
    referenceTitle: 'Go Challans Gois',
    src: '/images/about/spotlight/go-challans-gois.svg',
    width: 106,
  },
];

export interface HousingPressReference {
  readonly name: string;
  readonly publisher: string;
  readonly url: string;
}

const toAbsoluteSpotlightUrl = (href: string): string =>
  href.startsWith('http://') || href.startsWith('https://')
    ? href
    : `${SITE_BASE}${href.startsWith('/') ? '' : '/'}${href}`;

export const HOUSING_PRESS_REFERENCES: readonly HousingPressReference[] =
  HOUSING_SPOTLIGHT_LOGOS.flatMap((entry) =>
    entry.isPressArticle === true
      ? [
          {
            name: entry.referenceTitle ?? entry.label,
            publisher: entry.label,
            url: toAbsoluteSpotlightUrl(entry.href),
          },
        ]
      : []
  );

export const HOUSING_SPOTLIGHT_REFERENCES: readonly HousingPressReference[] =
  HOUSING_SPOTLIGHT_LOGOS.map((entry) => ({
    name: entry.referenceTitle ?? entry.label,
    publisher: entry.label,
    url: toAbsoluteSpotlightUrl(entry.href),
  }));

export interface HousingActualitesMeta {
  readonly breadcrumbName: string;
  readonly description: string;
  readonly heading: string;
  readonly heroAlt: string;
  readonly heroImage: string;
  readonly heroTagline: string;
  readonly seoTitle: string;
}

const ACTUALITES_META_BY_LOCALE: Readonly<
  Record<Locale, HousingActualitesMeta>
> = {
  en: {
    breadcrumbName: 'News & Guides',
    description:
      'News, house guides and Vendée itineraries from Le Clos du Petit Saint Thomas (4★ gîtes for 7 to 19 guests in La Garnache): gastronomic stays, Nordic bath & sauna, seminars, Noirmoutier and Atlantic beaches.',
    heading: 'News & Guides',
    heroAlt:
      '150 m² enclosed stone patio of Le Clos du Petit Saint Thomas in La Garnache',
    heroImage: '/photos/housing/patio.jpg',
    heroTagline:
      'House notes, stay ideas for 7 to 19 guests and weekend itineraries between the Marais Breton, Noirmoutier and the Atlantic coast.',
    seoTitle: `News & Guides — ${SITE_NAME}`,
  },
  fr: {
    breadcrumbName: 'Actualités',
    description:
      'Actualités, guides de séjour et itinéraires en Vendée du Clos du Petit Saint Thomas (gîtes 4★ de 7 à 19 personnes à La Garnache) : séjour gastronomique, sauna & bain nordique, séminaires, Noirmoutier et plages.',
    heading: 'Actualités & guides',
    heroAlt:
      'Patio clos de 150 m² du Clos du Petit Saint Thomas à La Garnache en Vendée',
    heroImage: '/photos/housing/patio.jpg',
    heroTagline:
      'Carnet de la maison, idées de séjours de 7 à 19 personnes et itinéraires week-end entre Marais Breton, Noirmoutier et côte vendéenne.',
    seoTitle: `Actualités & guides — ${SITE_NAME}`,
  },
};

export const getActualitesMeta = (locale: Locale): HousingActualitesMeta =>
  ACTUALITES_META_BY_LOCALE[locale];

export interface ActivitiesItinerariesMeta {
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
}

const ACTIVITIES_ITINERARIES_BY_LOCALE: Readonly<
  Record<Locale, ActivitiesItinerariesMeta>
> = {
  en: {
    eyebrow: 'Vendée day-trip & stay guides',
    heading: 'From La Garnache to the coast',
    intro:
      'Located at 16 Grand Rue in La Garnache, Le Clos puts Atlantic beaches (20 min), Île de Noirmoutier and the Passage du Gois (30 min), Nantes (45 min) and Puy du Fou (1 hr) within effortless driving distance.',
  },
  fr: {
    eyebrow: 'Guides d’itinéraires en Vendée',
    heading: 'Depuis La Garnache vers la côte',
    intro:
      'Depuis le 16 Grand Rue à La Garnache, vous rayonnez facilement vers les plages de Saint-Jean-de-Monts (20 min), Saint-Gilles-Croix-de-Vie (25 min), l’île de Noirmoutier et le Passage du Gois (30 min), Nantes (45 min) et le Puy du Fou (1 h).',
  },
};

export const getActivitiesItinerariesMeta = (
  locale: Locale
): ActivitiesItinerariesMeta => ACTIVITIES_ITINERARIES_BY_LOCALE[locale];
