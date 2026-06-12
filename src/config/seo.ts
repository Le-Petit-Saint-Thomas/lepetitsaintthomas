import type { SeoProps } from '../components/seo';

// Per-route SEO metadata, keyed by `router.pathname`. Centralised here so the
// metadata for every page lives in one place and `_app` can resolve it without
// each page having to render its own <Seo>. Routes without an entry fall back
// to the site-wide defaults defined in `config/site.ts`.
export const routeSeo: Record<string, SeoProps> = {
  '/': {
    description:
      'Restaurant gastronomique BIB Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100% fait-maison, produits locaux et de saison, entre Noirmoutier et Nantes.',
  },
  '/about': {
    title: 'À propos',
    description:
      "L'histoire du Petit Saint Thomas, restaurant gastronomique tenu par David et Magali à La Garnache, en Vendée.",
  },
  '/restaurant': {
    title: 'Le Restaurant',
    description:
      'Découvrez le restaurant gastronomique Le Petit Saint Thomas en Vendée : une cuisine fait-maison, BIB Michelin et Maître Restaurateur, au gré des saisons.',
  },
  '/catering': {
    title: 'Traiteur',
    description:
      'Traiteur mariage et événementiel sur-mesure en Vendée et Loire-Atlantique. Mariages, anniversaires et événements professionnels confiés au Petit Saint Thomas.',
  },
  '/wine': {
    title: 'Bar à Vins',
    description:
      'Le bar à vins et à manger du Petit Saint Thomas : petits plats à partager et soirées animées par une consultante en vin.',
  },
  '/menu': {
    title: 'La Carte',
    description:
      'Parcourez la carte du restaurant Le Petit Saint Thomas : une cuisine de saison, 100% fait-maison à partir de produits locaux.',
  },
  '/booking': {
    title: 'Réserver une table',
    description:
      'Réservez votre table au restaurant gastronomique Le Petit Saint Thomas à La Garnache, en Vendée.',
  },
  '/offer': {
    title: 'Offrir une expérience',
    description:
      'Offrez un bon cadeau pour une expérience gastronomique au Petit Saint Thomas, en Vendée.',
  },
  '/housing': {
    title: 'Hébergements',
    description:
      'Le Clos du Petit Saint Thomas : un hébergement intimiste et haut de gamme au cœur du bourg de La Garnache, jusqu’à 18 couchages.',
  },
  '/press': {
    title: 'Presse',
    description:
      'Le Petit Saint Thomas dans la presse : articles, récompenses et reconnaissances de notre restaurant gastronomique en Vendée.',
  },
  '/photos': {
    title: 'Galerie photos',
    description:
      'Galerie photos du restaurant Le Petit Saint Thomas : nos plats, notre cadre et nos événements en Vendée.',
  },
  '/takeaway': {
    title: 'Vente à emporter',
    description:
      'La vente à emporter du Petit Saint Thomas : notre cuisine gastronomique fait-maison à savourer chez vous, en Vendée.',
  },
  '/shop': {
    title: 'Boutique',
    description:
      'La boutique du Petit Saint Thomas : retrouvez nos produits et bons cadeaux.',
    // Placeholder page (no real content yet) — keep it out of search results.
    noindex: true,
  },
  '/video': {
    title: 'Vidéo',
    description:
      'Découvrez le restaurant Le Petit Saint Thomas en vidéo.',
  },
  '/cgv': {
    title: 'Conditions générales de vente',
    description:
      'Conditions générales de vente du Petit Saint Thomas.',
  },
};

/**
 * Resolve the SEO metadata for a given `router.pathname`. Admin routes are
 * marked `noindex` so they never appear in search results.
 */
export const resolveSeo = (pathname: string): SeoProps => {
  if (pathname.startsWith('/admin')) {
    return { noindex: true };
  }
  return routeSeo[pathname] ?? {};
};
