import type { PressLogo } from '@/components/press-logo-strip';
import type { Locale } from '@/i18n/routing';

export interface OpeningHoursSlot {
  readonly closes: string;
  readonly dayOfWeek: readonly string[];
  readonly opens: string;
}

/**
 * Single source of truth for Le Petit Saint Thomas service hours
 * (consumed by Schema.org OpeningHoursSpecification and `/llms.txt`).
 */
export const RESTAURANT_OPENING_HOURS: readonly OpeningHoursSlot[] = [
  {
    closes: '13:45',
    dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Saturday'],
    opens: '12:15',
  },
  {
    closes: '21:00',
    dayOfWeek: ['Wednesday', 'Thursday', 'Friday', 'Saturday'],
    opens: '19:30',
  },
  {
    closes: '13:45',
    dayOfWeek: ['Sunday'],
    opens: '12:15',
  },
];

export interface PressReference {
  readonly name: string;
  readonly publisher: string;
  readonly url: string;
}

export interface PressLogoEntry extends PressLogo {
  readonly referenceTitle?: string;
}

/**
 * Single source of truth for all verified press & media mentions featured on
 * `/about`, emitted in JSON-LD `subjectOf`, and rendered in `/about.md`.
 */
export const RESTAURANT_PRESS_LOGOS: readonly PressLogoEntry[] = [
  {
    alt: 'Guide Michelin',
    h: 'h-6 md:h-7',
    href: 'https://guide.michelin.com/fr/fr/pays-de-la-loire/la-garnache/restaurant/le-petit-st-thomas',
    referenceTitle: 'Le Petit Saint Thomas — Guide Michelin',
    src: '/photos/press/michelin.svg',
  },
  {
    alt: 'Ouest-France',
    h: 'h-9 md:h-11',
    links: [
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/la-garnache-85710/la-clef-cest-sadapter-25-ans-apres-sa-reprise-le-petit-saint-thomas-a-la-garnache-a-toujours-de-lappetit-6382bb7a-4ee3-11f1-88ee-769cab556f2f',
        label:
          '« La clef, c’est s’adapter » : 25 ans après sa reprise, le Petit Saint Thomas a toujours de l’appétit',
      },
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/la-garnache-85710/la-garnache-le-petit-saint-thomas-rouvre-en-mode-dynamique-6854493',
        label: 'Le Petit Saint Thomas rouvre en mode dynamique',
      },
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/challans-85300/depuis-10-ans-le-petit-saint-thomas-souvre-aux-ecoliers-1188528',
        label: 'Depuis 10 ans, le Petit Saint Thomas s’ouvre aux écoliers',
      },
      {
        href: 'https://www.ouest-france.fr/pays-de-la-loire/challans-85300/le-menu-du-gout-du-petit-saint-thomas-5322253',
        label: 'Le menu du goût du Petit Saint Thomas',
      },
    ],
    src: '/photos/press/ouest-france.svg',
  },
  {
    alt: 'RTL',
    h: 'h-7 md:h-9',
    href: 'https://www.rtl.fr/programmes/rtl-vous-regale/7900176382-noirmoutier-et-la-cote-vendeenne-gache-brioche-prefou-un-territoire-pour-les-gourmands',
    referenceTitle:
      'Noirmoutier et la côte vendéenne : un territoire pour les gourmands',
    src: '/photos/press/rtl.svg',
  },
  {
    alt: 'France Bleu',
    h: 'h-9 md:h-11',
    href: 'https://www.francebleu.fr/emissions/la-vie-en-bleu-l-invite-e-cuisine/loire-ocean/l-invite-e-cuisine-restauration-5',
    referenceTitle: 'La vie en bleu — L’invité cuisine : Le Petit Saint Thomas',
    src: '/photos/press/france-bleu.svg',
  },
  {
    alt: 'Sud Radio',
    h: 'h-10 md:h-12',
    href: 'https://www.youtube.com/watch?v=95-_mlLPZwk',
    referenceTitle: 'Le Petit Saint Thomas — Sud Radio',
    src: '/photos/press/sud-radio.svg',
  },
  {
    alt: 'M6',
    h: 'h-8 md:h-10',
    href: 'https://actu.m6.fr/divertissement/le-combat-des-regions-semaine-4-j5-resume-et-replay-de-lemission-du-5-aout-2022',
    referenceTitle: 'Le Combat des Régions — Semaine 4',
    src: '/photos/press/m6.svg',
  },
  {
    alt: 'France 3',
    h: 'h-6 md:h-7',
    href: 'https://www.youtube.com/watch?v=rlyS9xnfyw0',
    referenceTitle: 'Le Petit Saint Thomas — France 3',
    src: '/photos/press/france-3.svg',
  },
  {
    alt: 'France 5',
    h: 'h-6 md:h-7',
    href: 'https://www.youtube.com/watch?v=SDSp57qXPZA',
    referenceTitle: 'Le Petit Saint Thomas — France 5',
    src: '/photos/press/france-5.svg',
  },
  {
    alt: 'Le Petit Futé',
    h: 'h-9 md:h-11',
    href: 'https://www.petitfute.com/v28776-la-garnache-85710/c1165-restaurants/c4-cuisine-francaise/272621-le-petit-saint-thomas.html',
    referenceTitle: 'Le Petit Saint Thomas — Le Petit Futé',
    src: '/photos/press/petit-fute.png',
  },
  {
    alt: 'Gilles Pudlowski',
    h: 'h-8 md:h-9',
    href: 'https://www.gillespudlowski.com/31775/restaurants/vendee-le-wonderboy-de-la-garnache',
    referenceTitle: 'Vendée : le wonderboy de La Garnache',
    src: '/photos/press/pudlowski.png',
  },
  {
    alt: 'Le Courrier Vendéen',
    h: 'h-8 md:h-9',
    links: [
      {
        href: 'https://actu.fr/pays-de-la-loire/la-garnache_85096/qui-est-david-bourmaud-le-representant-de-la-vendee-dans-le-combat-des-regions-sur-m6_52804543.html',
        label:
          'Qui est David Bourmaud, le représentant de la Vendée dans le combat des régions sur M6',
      },
      {
        href: 'https://actu.fr/societe/vendee-des-repas-de-fetes-concotes-par-des-cuisiniers-en-direct-sur-internet-en-decembre_37723350.html',
        label:
          'Des repas de fêtes concoctés par des cuisiniers en direct sur internet',
      },
    ],
    src: '/photos/press/courrier-vendeen.png',
  },
  {
    alt: 'TV Vendée',
    h: 'h-8 md:h-9',
    href: 'https://www.dailymotion.com/video/xugruo',
    referenceTitle: 'Le Petit Saint Thomas — TV Vendée',
    src: '/photos/press/tv-vendee.png',
  },
  {
    alt: 'Nov FM',
    h: 'h-9 md:h-11',
    href: 'https://novmaradio.fr/podcasts/les-reportages-138/le-petit-saint-thomas-fete-ses-25-ans-781',
    referenceTitle: 'Le Petit Saint Thomas fête ses 25 ans',
    src: '/photos/press/nov-fm.png',
  },
];

export const RESTAURANT_PRESS_REFERENCES: readonly PressReference[] =
  RESTAURANT_PRESS_LOGOS.flatMap((entry) => {
    if (entry.links && entry.links.length > 0) {
      return entry.links.map((link) => ({
        name: link.label,
        publisher: entry.alt,
        url: link.href,
      }));
    }

    if (entry.href) {
      return [
        {
          name: entry.referenceTitle ?? entry.alt,
          publisher: entry.alt,
          url: entry.href,
        },
      ];
    }

    return [];
  });

export interface ActualitesMeta {
  readonly breadcrumbName: string;
  readonly description: string;
  readonly heading: string;
  readonly heroAlt: string;
  readonly heroImage: string;
  readonly seoTitle: string;
}

const ACTUALITES_META_BY_LOCALE: Readonly<Record<Locale, ActualitesMeta>> = {
  en: {
    breadcrumbName: 'News & Guides',
    description:
      'Editorial guides from Le Petit Saint Thomas in La Garnache (Vendée): gastronomic stay with Le Clos, Michelin dining near Challans, wedding catering, gift boxes and stops between Nantes and Noirmoutier.',
    heading: 'News & Guides',
    heroAlt:
      'Sunlit veranda of Le Petit Saint Thomas restaurant in La Garnache, Vendée',
    heroImage: '/photos/restaurant/carousel-veranda.jpg',
    seoTitle: 'News & Guides — Dining & Vendée',
  },
  fr: {
    breadcrumbName: 'Actualités',
    description:
      'Actualités et guides du Petit Saint Thomas à La Garnache (Vendée) : séjour gastronomique avec Le Clos, table sélectionnée au Guide Michelin près de Challans, traiteur mariage, bons cadeaux et escale entre Nantes et Noirmoutier.',
    heading: 'Actualités & guides',
    heroAlt:
      'Véranda lumineuse du restaurant Le Petit Saint Thomas à La Garnache en Vendée',
    heroImage: '/photos/restaurant/carousel-veranda.jpg',
    seoTitle: 'Actualités & guides — La table en Vendée',
  },
};

export const getActualitesMeta = (locale: Locale): ActualitesMeta =>
  ACTUALITES_META_BY_LOCALE[locale];
