import type {
  Activity,
  FooterLink,
  GalleryImage,
  Housing,
  Service,
} from '@/types/content';

import type { ActivityDetail, GalleryGroup, SiteContent } from './types';

// Le Clos du Petit Saint Thomas — real French content (canonical).
// Filler written to fill rich template sections is marked TODO(content).

export const housings: Housing[] = [
  {
    description:
      "Une maison sur deux niveaux classée 4 étoiles, jusqu'à 12 personnes, à la décoration « Arty » qui met à l'honneur les artistes locaux, avec son sauna et son entrée privative.",
    href: '/hebergements/la-villa-arty',
    mainImage: '/photos/housing/arty-main.jpg',
    name: 'La Villa Arty',
    slug: 'la-villa-arty',
    thumbImage: '/photos/housing/arty-thumb.jpg',
  },
  {
    description:
      "Un ancien atelier de peintre rénové, classé 4 étoiles, jusqu'à 7 personnes, avec sa grande verrière ouverte sur le patio, son bain nordique et son entrée privative.",
    href: '/hebergements/l-atelier-d-artistes',
    mainImage: '/photos/housing/atelier-main.jpg',
    name: "L'Atelier d'Artistes",
    slug: 'l-atelier-d-artistes',
    thumbImage: '/photos/housing/entree-artiste.jpg',
  },
  {
    description:
      "La Villa Arty et l'Atelier d'Artistes réunis : jusqu'à 19 couchages et un extérieur entièrement privatisé, autour du patio du XVIIᵉ siècle.",
    footerName: 'Le Clos',
    href: '/hebergements/le-clos-du-petit-saint-thomas',
    mainImage: '/photos/housing/clos-main.jpg',
    name: 'Le Clos du Petit Saint Thomas',
    slug: 'le-clos-du-petit-saint-thomas',
    thumbImage: '/photos/housing/patio.jpg',
  },
];

export const housingDetails: SiteContent['housingDetails'] = {
  'l-atelier-d-artistes': {
    ...housings[1],
    amenities: [
      {
        description:
          '1 chambre double avec lit bébé + 1 chambre triple + 1 canapé double convertible',
        title: 'Chambres',
      },
      { description: '2 salles de douche, 1 WC', title: 'Salles de bain' },
      {
        description: '1 bain nordique extérieur 4 à 6 places',
        title: 'Bain nordique',
      },
      {
        description:
          'jardin, tables, chaises, brasero, plancha professionnelle, parasols, chiliennes',
        title: 'Extérieur',
      },
      {
        description:
          'WiFi, TV connectée, enceinte connectée, four, micro-ondes, machine à café, bouilloire, grille-pain, lave-vaisselle, réfrigérateur, congélateur, nécessaire de cuisine, nécessaire de ménage, machine à laver, sèche-linge, sèche-cheveux',
        title: 'Équipements',
      },
    ],
    amenitiesSubtitle: "Jusqu'à 7 personnes, 2 chambres, 2 salles de bain",
    designToneSubtitle:
      "Le caractère d'un ancien atelier de peintre, baigné de lumière par sa verrière.",
    galleryBlurb: 'Le salon, la verrière, les chambres et le patio.',
    galleryHeading: "L'Atelier d'Artistes en images",
    galleryImages: [
      {
        alt: "Entrée de l'Atelier d'Artistes",
        src: '/photos/housing/entree-artiste.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery1.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery2.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery3.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery4.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery5.jpg',
      },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/artiste-gallery6.jpg',
      },
    ],
    intro:
      "L'Atelier d'Artistes est un ancien atelier de peintre aujourd'hui rénové, à louer tout au long de l'année, classé 4 étoiles. Il peut accueillir jusqu'à 7 personnes et bénéficie d'une entrée privative.",
    locationBody:
      'Dans le bourg historique de La Garnache, sur la bande rétro-littorale vendéenne. Toutes les commodités sont accessibles à pied (boulangerie, supermarché, restaurant, pharmacie, tabac…).',
    locationHeading: 'Situation',
    roomFeatures: [
      'Shampooing & gel douche éco-responsables',
      'Cuisine entièrement équipée et électroménager',
      'WiFi et TV connectée',
      'Parking gratuit',
      'Jardin partagé avec la Villa Arty',
      'Local buanderie',
      'Linge de lit et de toilette fourni en supplément',
    ],
    roomFeaturesTitle: 'À votre disposition :',
    rooms: [
      {
        count: '1',
        description:
          "À l'étage, une chambre double avec un lit bébé, accompagnée de sa salle de bain.",
        name: 'suite spacieuse',
      },
      {
        count: '1',
        description:
          "À l'étage également, une chambre avec 3 lits simples, idéale par exemple pour les enfants.",
        name: 'chambre triple',
      },
      {
        count: '1',
        description:
          'Au rez-de-chaussée, un salon douillet avec un canapé double convertible et une grande verrière donnant sur le patio, pour cuisiner et se réunir.',
        name: 'salon à verrière',
      },
      {
        count: '1',
        description:
          "Sous l'arbre à sureau, détendez-vous dans le bain nordique 4 à 6 places, chauffé au feu de bois.",
        name: 'bain nordique extérieur',
      },
      {
        count: '1',
        description:
          "Une salle de douche avec WC et une buanderie complètent l'équipement.",
        name: 'salle de douche & buanderie',
      },
    ],
    storyBody:
      "C'était l'atelier d'un peintre ; il en garde la grande verrière ouverte sur le patio, pour une sensation dedans-dehors incomparable.",
    storyHeading: "L'esprit atelier",
    tagline: "Un ancien atelier de peintre, jusqu'à 7 personnes",
  },
  'la-villa-arty': {
    ...housings[0],
    amenities: [
      {
        description:
          '4 chambres doubles + 2 canapés doubles convertibles + 1 lit bébé',
        title: 'Chambres',
      },
      {
        description: '4 salles de douche, 1 salle de bain, 3 WC',
        title: 'Salles de bain',
      },
      { description: '1 sauna quatre places', title: 'Sauna' },
      {
        description:
          'jardin, tables, chaises, brasero, plancha professionnelle, parasols, chiliennes',
        title: 'Extérieur',
      },
      {
        description:
          'WiFi, TV connectée, enceinte connectée, four, micro-ondes, machine à café, bouilloire, grille-pain, lave-vaisselle, réfrigérateur, congélateur, nécessaire de cuisine, nécessaire de ménage, machine à laver, sèche-linge, sèche-cheveux',
        title: 'Équipements',
      },
    ],
    amenitiesSubtitle: "Jusqu'à 12 personnes, 4 chambres, 5 salles de bain",
    designToneSubtitle:
      'Une décoration « Arty », qui fait la part belle aux artistes locaux.',
    galleryBlurb:
      "Le salon, les chambres d'artistes, le sauna et le patio intérieur.",
    galleryHeading: 'La Villa Arty en images',
    galleryImages: [
      {
        alt: 'Entrée de la Villa Arty',
        src: '/photos/housing/entree-arty.jpg',
      },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery1.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery2.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery3.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery4.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery5.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/arty-gallery6.jpg' },
    ],
    intro:
      "La Villa Arty est une maison sur 2 niveaux à louer tout au long de l'année, classée 4 étoiles. Elle peut accueillir jusqu'à 12 personnes et possède son entrée privative. La décoration est « Arty », avec des touches artistiques fortes et un clin d'œil à nos artistes locaux. Profitez des chambres Paul Baudry, Henri Murail, Cécile Sauvage, Florelle…",
    locationBody:
      'Dans le bourg historique de La Garnache, sur la bande rétro-littorale vendéenne. Toutes les commodités sont accessibles à pied (boulangerie, supermarché, restaurant, pharmacie, tabac…).',
    locationHeading: 'Situation',
    roomFeatures: [
      'Shampooing & gel douche éco-responsables',
      'Cuisine entièrement équipée et électroménager',
      'WiFi et TV connectée',
      'Parking gratuit',
      "Jardin partagé avec l'Atelier d'Artistes",
      'Local buanderie',
      'Linge de lit et de toilette fourni en supplément',
    ],
    roomFeaturesTitle: 'À votre disposition :',
    rooms: [
      {
        count: '4',
        description:
          "Spacieuses et lumineuses, chacune avec sa propre salle de bain, dont les chambres Paul Baudry, Henri Murail, Cécile Sauvage et Florelle, desservies à l'étage par un vieil escalier en bois donnant sur le patio.",
        name: 'chambres doubles',
      },
      {
        count: '1',
        description:
          "Au rez-de-chaussée, un salon douillet avec deux canapés doubles convertibles et une salle à manger conviviale pouvant accueillir jusqu'à 30 convives.",
        name: 'salon & salle à manger',
      },
      {
        count: '1',
        description: 'Tout le nécessaire pour cuisiner et se réunir.',
        name: 'cuisine entièrement équipée',
      },
      {
        count: '1',
        description:
          "Installé dans l'ancienne pièce du four à bois, avec sa salle de douche et WC.",
        name: 'sauna quatre places',
      },
    ],
    storyBody:
      "La décoration met à l'honneur les artistes vendéens, jusque dans le nom des chambres : Paul Baudry, Henri Murail, Cécile Sauvage, Florelle. C'est tout l'esprit de la maison.",
    storyHeading: "L'esprit Arty",
    tagline: "Une villa de charme, jusqu'à 12 personnes",
  },
  'le-clos-du-petit-saint-thomas': {
    ...housings[2],
    amenities: [
      {
        description:
          '5 chambres doubles + 1 chambre triple + 3 canapés doubles convertibles + 2 lits bébé',
        title: 'Chambres',
      },
      { description: '7 salles de bain (5 + 2)', title: 'Salles de bain' },
      {
        description: '1 sauna quatre places dans la Villa Arty',
        title: 'Sauna',
      },
      {
        description: '1 bain nordique extérieur 4 à 6 places',
        title: 'Bain nordique',
      },
      {
        description:
          'tables, chaises, brasero, plancha professionnelle, parasols, chiliennes, parking gratuit',
        title: 'Extérieur',
      },
      {
        description:
          'WiFi, TV connectées, enceintes connectées, fours, micro-ondes, machines à café, bouilloires, grille-pains, lave-vaisselles, réfrigérateurs, congélateurs, nécessaire de cuisine, nécessaire de ménage, machine à laver, sèche-linge, sèche-cheveux',
        title: 'Équipements',
      },
    ],
    amenitiesSubtitle: "Jusqu'à 19 couchages, extérieur entièrement privatif",
    designToneSubtitle:
      "Le charme d'antan et le confort moderne, autour d'un patio sans vis-à-vis.",
    galleryBlurb: 'Le patio, les deux bâtisses et leurs espaces de vie.',
    galleryHeading: 'Le Clos en images',
    galleryImages: [
      { alt: 'Le patio du Clos', src: '/photos/housing/patio.jpg' },
      { alt: 'Le patio', src: '/photos/housing/patio-gallery1.jpg' },
      { alt: 'Le patio', src: '/photos/housing/patio-gallery2.jpg' },
      { alt: 'Le patio', src: '/photos/housing/patio-gallery3.jpg' },
      { alt: 'La Villa Arty', src: '/photos/housing/entree-arty.jpg' },
      {
        alt: "L'Atelier d'Artistes",
        src: '/photos/housing/entree-artiste.jpg',
      },
      { alt: 'Le patio', src: '/photos/housing/patio-gallery4.jpg' },
    ],
    heroName: 'Clos du Petit Saint Thomas',
    heroWelcome: 'Bienvenue au',
    // Content pending verification: combined "Le Clos" copy is composed from the two gîtes' real facts
    // (no dedicated source copy existed beyond reciprocal sentences) — review with owner.
    intro:
      "Le Clos du Petit Saint Thomas réunit la Villa Arty (12 couchages) et l'Atelier d'Artistes (7 couchages), reliés par le patio. Privatisez l'ensemble pour accueillir jusqu'à 19 personnes, avec un extérieur entièrement privatif.",
    locationBody:
      'En plein bourg de La Garnache, dans une rue tranquille et sans vis-à-vis, avec deux entrées indépendantes. Toutes les commodités sont accessibles à pied (boulangerie, supermarché, restaurant, pharmacie, tabac…).',
    locationHeading: 'Situation',
    roomFeatures: [
      'Shampooing & gel douche éco-responsables',
      'Deux cuisines entièrement équipées et électroménager',
      'WiFi et TV connectée',
      'Parking gratuit',
      'Patio de 150 m² : plancha, brasero, bain nordique & grande table de jardin',
      'Local buanderie',
      'Linge de lit et de toilette fourni en supplément',
    ],
    roomFeaturesTitle: 'À votre disposition :',
    rooms: [
      {
        count: '6',
        description:
          "4 chambres dans la Villa Arty et 2 dans l'Atelier d'Artistes, toutes avec leur salle de bain.",
        name: 'chambres',
      },
      {
        count: '1',
        description:
          'Une cour intérieure pavée et arborée, sans vis-à-vis, reliant les deux bâtisses : plancha, brasero, bain nordique et grande table de jardin.',
        name: 'patio de 150 m²',
      },
      {
        count: '1',
        description:
          "Dans la Villa Arty, installé dans l'ancienne pièce du four à bois.",
        name: 'sauna quatre places',
      },
      {
        count: '1',
        description:
          "Sous l'arbre à sureau, détendez-vous dans le bain nordique 4 à 6 places, chauffé au feu de bois.",
        name: 'bain nordique extérieur',
      },
      {
        count: '2',
        description:
          'Chaque maison dispose de son salon, de sa cuisine entièrement équipée et de son entrée privative.',
        name: 'salons & cuisines équipées',
      },
    ],
    storyBody:
      "Plus de 400 m² refaits par deux architectes locaux, qui ont cherché l'équilibre entre le charme d'antan et le confort moderne, avec une décoration artistique. Les deux bâtisses et leur patio, sans vis-à-vis, ont été pensés pour vous offrir une intimité totale.",
    storyHeading: 'Deux bâtisses du XVIIᵉ siècle',
    tagline: "Les deux gîtes réunis, jusqu'à 19 couchages",
  },
};

// Home "Services" section — 4 cards summarising what's included / on offer.
export const services: Service[] = [
  {
    description:
      "Un sauna finlandais quatre places, installé dans l'ancienne pièce du four à pain, avec sa salle de douche et ses WC. À combiner avec notre bain nordique extérieur pour 4 à 6 personnes, à utiliser toute l'année en bain chaud (chauffé au feu de bois) ou froid.",
    image: '/photos/service/sauna.jpg',
    number: '01',
    title: 'Sauna finlandais & bain nordique',
  },
  {
    description:
      "Chaque cuisine est équipée de façon professionnelle, avec tout l'électroménager, la vaisselle et le nécessaire de cuisine.",
    image: '/photos/service/kitchen-pro.jpg',
    number: '02',
    title: 'Cuisine & électroménager',
  },
  {
    description:
      "Le ménage de fin de séjour est inclus dans chaque réservation. Le linge en coton (lit, toilette, torchons) et les lits faits à l'arrivée sont proposés en supplément.",
    image: '/photos/service/sink.jpg',
    number: '03',
    title: 'Ménage',
  },
  {
    description:
      'Réunions de famille, mariages en petit comité, séminaires, shootings photo… privatisez le Clos pour vos événements, avec ou sans couchage.',
    image: '/photos/privatisation/shooting-photo.webp',
    number: '04',
    title: 'La privatisation',
  },
];

// Carte des services « à la carte » présentée sur la page /services.
// Chaque entrée renvoie, via detailImages, vers la page correspondante de la
// carte imprimée (versions FR ici, EN dans en.ts), affichée dans un popup.
export const extraServices: Service[] = [
  {
    description: 'Préparé maison par Le Petit Saint Thomas.',
    detailImages: ['/photos/services/menus/petit-dejeuner-fr.webp'],
    image: '/photos/service/petit-dejeuner.webp',
    number: '06',
    title: 'Panier petit déjeuner',
  },
  {
    description:
      'Apéritifs, plats en cocotte, plancha & barbecue bio… faits maison par Le Petit Saint Thomas.',
    detailImages: [
      '/photos/services/menus/aperitif-fr.webp',
      '/photos/services/menus/cocotte-fr.webp',
      '/photos/services/menus/plancha-fr.webp',
      '/photos/services/menus/sucre-fr.webp',
    ],
    image: '/photos/service/aperitifs-brunch.webp',
    number: '07',
    title: 'Apéritifs & repas',
  },
  {
    description: 'Avec ou sans alcool.',
    detailImages: [
      '/photos/services/menus/vins-fr.webp',
      '/photos/services/menus/cocktails-fr.webp',
    ],
    image: '/photos/service/boissons-jars.webp',
    number: '08',
    title: 'Les boissons',
  },
  {
    description:
      'Créée sur mesure et animée par une professionnelle. À partir de 4 personnes.',
    detailImages: ['/photos/services/menus/degustation-fr.webp'],
    image: '/photos/service/degustation-sarah.webp',
    number: '09',
    title: 'Dégustation de vins',
  },
  {
    description:
      'Renforcement musculaire, cross training ou pilates, en solo ou en groupe, animés à domicile par Layla.',
    detailImages: ['/photos/services/menus/sport-fr.webp'],
    image: '/photos/service/cours-de-sport-layla-v4.webp',
    number: '10',
    title: 'Cours de sport',
  },
  {
    description:
      "Soin énergétique d'une heure, corps entier, à l'huile bio, réalisé par Laurence.",
    detailImages: ['/photos/services/menus/massage-fr.webp'],
    image: '/photos/service/massage.jpg',
    number: '11',
    title: 'Massage à domicile',
  },
];

export const allServices: Service[] = [
  {
    description:
      "Un sauna finlandais quatre places, installé dans l'ancienne pièce du four à pain, avec sa salle de douche et ses WC.",
    image: '/photos/service/sauna.jpg',
    number: '01',
    title: 'Sauna finlandais',
  },
  {
    description:
      "Un bain nordique extérieur pour 4 à 6 personnes, à utiliser toute l'année en bain chaud (chauffé au feu de bois) ou froid. À combiner avec le sauna finlandais.",
    image: '/photos/service/bain-nordique.webp',
    imagePosition: '50% 75%',
    number: '02',
    title: 'Bain nordique',
  },
  ...services.slice(1),
  ...extraServices,
].map((service, index) => ({
  ...service,
  number: String(index + 1).padStart(2, '0'),
}));

// "Activities" repurposed → Alentours (the area).
export const activities: Activity[] = [
  {
    image: '/photos/activities/plages.jpg',
    slug: 'plages',
    title: 'Les plages',
  },
  {
    image: '/photos/activities/puy-du-fou.jpg',
    slug: 'puy-du-fou',
    title: 'Le Puy du Fou',
  },
  {
    image: '/photos/service/gois-2.jpg',
    slug: 'passage-du-gois',
    title: 'Le passage du Gois',
  },
  {
    image: '/photos/activities/noirmoutier.jpg',
    slug: 'noirmoutier',
    title: 'Les îles : Yeu et Noirmoutier',
  },
  {
    image: '/photos/activities/marais-breton-bourrine.jpg',
    slug: 'marais-breton',
    title: 'Le Marais Breton Vendéen',
  },
  {
    image: '/photos/activities/nantes.jpg',
    slug: 'nantes',
    title: 'La Ville de Nantes',
  },
  {
    image: '/photos/activities/grand-air-plage-la-terriere.webp',
    imagePosition: 'right center',
    slug: 'grand-air',
    title: 'Le grand air',
  },
];

export const activityDetails: ActivityDetail[] = [
  {
    ...activities[0],
    description:
      "Saint-Jean-de-Monts à 20 min, le port de Saint-Gilles-Croix-de-Vie à 25 min, l'île de Noirmoutier et son passage du Gois à 30 min, la baie des Sables-d'Olonne à 1 h.",
    tagline: 'À 20 minutes des premières plages.',
  },
  {
    ...activities[1],
    description:
      'Le Puy du Fou, plusieurs fois élu meilleur parc du monde, est à 1 h de route du Clos. Prévoyez la journée.',
    tagline: 'Le grand parc à une heure.',
  },
  {
    ...activities[2],
    description:
      "Le célèbre passage du Gois, qui relie le continent à l'île de Noirmoutier, est à 30 minutes. À découvrir à marée basse.",
    tagline: 'La route qui disparaît sous la mer.',
  },
  {
    ...activities[3],
    description:
      "Noirmoutier, ses marais salants et ses plages, à 30 minutes par le pont ou le passage du Gois ; l'île d'Yeu, plus sauvage, à une traversée en bateau depuis Fromentine.",
    tagline: 'Cap sur les îles.',
  },
  {
    ...activities[4],
    description:
      "La Garnache est bordée d'un côté par le Marais Breton Vendéen, de l'autre par le bocage, ses prairies et ses forêts. De quoi marcher des heures.",
    tagline: 'Entre marais et bocage.',
  },
  {
    ...activities[5],
    description:
      "Le château des ducs de Bretagne, les Machines de l'île et le Jardin des plantes : Nantes se visite en une journée, à 45 minutes du Clos.",
    tagline: 'La cité des ducs, à 45 minutes.',
  },
  {
    ...activities[6],
    description:
      "Entre le Marais Breton, le bocage vendéen et les plages de l'océan, les activités de plein air ne manquent pas : randonnée, vélo, balades nature, baignade et sports nautiques au fil des saisons.",
    tagline: 'Marais, bocage et océan à portée de main.',
  },
];

export const extraActivityDetails: ActivityDetail[] = [];

export const allActivityDetails: ActivityDetail[] = [
  ...activityDetails,
  ...extraActivityDetails,
];

// Home gallery marquee — 5 images.
export const galleryImages: GalleryImage[] = [
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie1.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie2.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie3.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie4.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie5.webp',
  },
];

// Extended gallery for the /gallery page.
export const fullGallery: GalleryImage[] = [
  ...galleryImages,
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie6.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie7.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie8.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie9.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie10.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie11.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie12.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie13.webp',
  },
  {
    alt: 'Le Clos du Petit Saint Thomas',
    src: '/photos/gallery/optimized/galerie14.webp',
  },
  { alt: 'Le salon du Clos', src: '/photos/gallery/optimized/salon-clos.webp' },
];

// /gallery page — rooms grouped by housing (Villa Arty, Atelier d'Artistes, Le Clos).
export const galleryByHousing: GalleryGroup[] = [
  {
    anchor: 'arty-salon',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Salon — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-01-1.webp',
      },
      {
        alt: 'Salon — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-01-2.webp',
      },
      {
        alt: 'Salon — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-01-3.webp',
      },
      {
        alt: 'Salon — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-01-4.webp',
      },
      {
        alt: 'Salon — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-01-5.webp',
      },
      {
        alt: 'Salon — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-01-6.webp',
      },
      {
        alt: 'Salon — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-01-7.webp',
      },
      {
        alt: 'Salon — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-01-8.webp',
      },
    ],
    label: 'Salon',
    slug: 'arty-salon',
  },
  {
    anchor: 'arty-entree',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Entrée — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-02-1.webp',
      },
      {
        alt: 'Entrée — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-02-2.webp',
      },
      {
        alt: 'Entrée — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-02-3.webp',
      },
      {
        alt: 'Entrée — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-02-4.webp',
      },
      {
        alt: 'Entrée — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-02-5.webp',
      },
      {
        alt: 'Entrée — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-02-6.webp',
      },
    ],
    label: 'Entrée',
    slug: 'arty-entree',
  },
  {
    anchor: 'arty-salle-a-manger',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-03-1.webp',
      },
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-03-2.webp',
      },
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-03-3.webp',
      },
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-03-4.webp',
      },
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-03-5.webp',
      },
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-03-6.webp',
      },
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-03-7.webp',
      },
      {
        alt: 'Salle à manger — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-03-8.webp',
      },
    ],
    label: 'Salle à manger',
    slug: 'arty-salle-a-manger',
  },
  {
    anchor: 'arty-cuisine',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Cuisine — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-04-1.webp',
      },
      {
        alt: 'Cuisine — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-04-2.webp',
      },
      {
        alt: 'Cuisine — Villa Arty',
        aspect: 1.661,
        src: '/photos/gallery/sorted/gallery-04-3.webp',
      },
      {
        alt: 'Cuisine — Villa Arty',
        aspect: 1.679,
        src: '/photos/gallery/sorted/gallery-04-4.webp',
      },
      {
        alt: 'Cuisine — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-04-5.webp',
      },
      {
        alt: 'Cuisine — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-04-6.webp',
      },
      {
        alt: 'Cuisine — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-04-7.webp',
      },
    ],
    label: 'Cuisine',
    slug: 'arty-cuisine',
  },
  {
    anchor: 'arty-sauna',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Sauna — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-05-1.webp',
      },
      {
        alt: 'Sauna — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-05-2.webp',
      },
      {
        alt: 'Sauna — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-05-3.webp',
      },
      {
        alt: 'Sauna — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-05-4.webp',
      },
      {
        alt: 'Sauna — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-05-5.webp',
      },
      {
        alt: 'Sauna — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-05-6.webp',
      },
      {
        alt: 'Sauna — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-05-7.webp',
      },
    ],
    label: 'Sauna',
    slug: 'arty-sauna',
  },
  {
    anchor: 'arty-palier',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Palier — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-07-1.webp',
      },
      {
        alt: 'Palier — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-07-2.webp',
      },
      {
        alt: 'Palier — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-07-3.webp',
      },
      {
        alt: 'Palier — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-07-4.webp',
      },
    ],
    label: 'Palier',
    slug: 'arty-palier',
  },
  {
    anchor: 'arty-chambre-florelle',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Chambre Florelle — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-08-1.webp',
      },
      {
        alt: 'Chambre Florelle — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-08-2.webp',
      },
      {
        alt: 'Chambre Florelle — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-08-3.webp',
      },
      {
        alt: 'Chambre Florelle — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-08-4.webp',
      },
      {
        alt: 'Chambre Florelle — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-08-5.webp',
      },
      {
        alt: 'Chambre Florelle — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-08-6.webp',
      },
      {
        alt: 'Chambre Florelle — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-08-7.webp',
      },
    ],
    label: 'Chambre Florelle',
    slug: 'arty-chambre-florelle',
  },
  {
    anchor: 'arty-chambre-baudry',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-10-1.webp',
      },
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-10-2.webp',
      },
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-10-3.webp',
      },
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-10-4.webp',
      },
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-10-5.webp',
      },
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-10-6.webp',
      },
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-10-7.webp',
      },
      {
        alt: 'Chambre Baudry — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-10-8.webp',
      },
    ],
    label: 'Chambre Baudry',
    slug: 'arty-chambre-baudry',
  },
  {
    anchor: 'arty-chambre-murail',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Chambre Murail — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-11-1.webp',
      },
      {
        alt: 'Chambre Murail — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-11-2.webp',
      },
      {
        alt: 'Chambre Murail — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-11-3.webp',
      },
      {
        alt: 'Chambre Murail — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-11-4.webp',
      },
      {
        alt: 'Chambre Murail — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-11-5.webp',
      },
      {
        alt: 'Chambre Murail — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-11-6.webp',
      },
    ],
    label: 'Chambre Murail',
    slug: 'arty-chambre-murail',
  },
  {
    anchor: 'arty-chambre-sauvage',
    axis: 'Villa Arty',
    images: [
      {
        alt: 'Chambre Sauvage — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-12-1.webp',
      },
      {
        alt: 'Chambre Sauvage — Villa Arty',
        aspect: 1.822,
        src: '/photos/gallery/sorted/gallery-12-2.webp',
      },
      {
        alt: 'Chambre Sauvage — Villa Arty',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-12-3.webp',
      },
      {
        alt: 'Chambre Sauvage — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-12-4.webp',
      },
      {
        alt: 'Chambre Sauvage — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-12-5.webp',
      },
      {
        alt: 'Chambre Sauvage — Villa Arty',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-12-6.webp',
      },
    ],
    label: 'Chambre Sauvage',
    slug: 'arty-chambre-sauvage',
  },
  {
    anchor: 'atelier-cuisine',
    axis: "Atelier d'Artistes",
    images: [
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-13-1.webp',
      },
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-13-2.webp',
      },
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-13-3.webp',
      },
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-13-4.webp',
      },
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-13-5.webp',
      },
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-13-6.webp',
      },
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-13-7.webp',
      },
      {
        alt: "Cuisine — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-13-8.webp',
      },
    ],
    label: 'Cuisine',
    slug: 'atelier-cuisine',
  },
  {
    anchor: 'atelier-salon',
    axis: "Atelier d'Artistes",
    images: [
      {
        alt: "Salon — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-14-1.webp',
      },
      {
        alt: "Salon — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-14-2.webp',
      },
      {
        alt: "Salon — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-14-3.webp',
      },
      {
        alt: "Salon — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-14-4.webp',
      },
      {
        alt: "Salon — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-14-5.webp',
      },
      {
        alt: "Salon — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-14-6.webp',
      },
    ],
    label: 'Salon',
    slug: 'atelier-salon',
  },
  {
    anchor: 'atelier-chambre-de-fauveau',
    axis: "Atelier d'Artistes",
    images: [
      {
        alt: "Chambre De Fauveau — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-15-1.webp',
      },
      {
        alt: "Chambre De Fauveau — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-15-2.webp',
      },
      {
        alt: "Chambre De Fauveau — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-15-3.webp',
      },
      {
        alt: "Chambre De Fauveau — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-15-4.webp',
      },
    ],
    label: 'Chambre De Fauveau',
    slug: 'atelier-chambre-de-fauveau',
  },
  {
    anchor: 'atelier-chambre-simon',
    axis: "Atelier d'Artistes",
    images: [
      {
        alt: "Chambre Simon — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-16-1.webp',
      },
      {
        alt: "Chambre Simon — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-16-2.webp',
      },
      {
        alt: "Chambre Simon — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-16-3.webp',
      },
      {
        alt: "Chambre Simon — Atelier d'Artistes",
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-16-4.webp',
      },
      {
        alt: "Chambre Simon — Atelier d'Artistes",
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-16-5.webp',
      },
    ],
    label: 'Chambre Simon',
    slug: 'atelier-chambre-simon',
  },
  {
    anchor: 'clos-jardin',
    axis: 'Le Clos',
    images: [
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-06-1.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-06-2.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-06-3.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-06-4.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-06-5.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-06-6.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.667,
        src: '/photos/gallery/sorted/gallery-06-7.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-06-8.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 1.5,
        src: '/photos/gallery/sorted/gallery-06-9.webp',
      },
      {
        alt: 'Jardin — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-06-10.webp',
      },
    ],
    label: 'Jardin',
    slug: 'clos-jardin',
  },
  {
    anchor: 'clos-entrees-privatives',
    axis: 'Le Clos',
    images: [
      {
        alt: 'Entrées privatives — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-17-1.webp',
      },
      {
        alt: 'Entrées privatives — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-17-2.webp',
      },
      {
        alt: 'Entrées privatives — Le Clos',
        aspect: 0.75,
        src: '/photos/gallery/sorted/gallery-17-3.webp',
      },
    ],
    label: 'Entrées privatives',
    slug: 'clos-entrees-privatives',
  },
];

export const faqs = [
  {
    a: "La Villa Arty accueille jusqu'à 12 personnes, l'Atelier d'Artistes jusqu'à 7, et le Clos complet (les deux réunis) jusqu'à 19 couchages.",
    q: 'Quelle est la capacité des hébergements ?',
  },
  {
    a: "L'arrivée se fait à partir de 15h et le départ avant 10h. S'il n'y a pas de réservation juste avant ou après votre séjour, on s'arrange volontiers sur ces horaires : n'hésitez pas à nous le demander.",
    q: "À quelle heure se font l'arrivée et le départ ?",
  },
  {
    a: "Les produits de bain éco-responsables (gel douche, savon, shampooing) sont inclus. Le linge en coton (draps, serviettes, torchons) et les lits faits à l'arrivée sont proposés en supplément.",
    q: 'Le linge et les produits de bain sont-ils fournis ?',
  },
  {
    a: 'Les frais de ménage sont à régler en supplément à la réservation. Pour les séjours de plus de 10 jours, un ménage supplémentaire est inclus.',
    q: 'Le ménage est-il compris ?',
  },
  {
    a: "Une caution de 2000 € est demandée par bâtisse (Villa Arty ou Atelier d'Artistes), soit 4000 € pour le Clos complet.",
    q: 'Quel est le montant de la caution ?',
  },
  {
    a: "Oui. Le Clos, la Villa Arty et l'Atelier d'Artistes se privatisent pour vos événements privés ou professionnels, avec ou sans couchage : à la demi-journée, à la journée ou pour une ou plusieurs nuitées.",
    q: 'Peut-on privatiser le lieu pour un événement ?',
  },
  {
    a: 'Oui, le WiFi est disponible dans les deux hébergements.',
    q: 'Le WiFi est-il disponible ?',
  },
  {
    a: 'Deux parkings publics gratuits se situent à proximité du lieu.',
    q: 'Y a-t-il un parking ?',
  },
  {
    a: "La Villa Arty et l'Atelier d'Artistes disposent chacun d'un lit bébé. Nous pouvons également fournir rehausseurs et chaise bébé. Quelques jeux sont également à votre disposition.",
    q: 'Y a-t-il des équipements pour les enfants ?',
  },
  {
    a: 'Nous laissons à disposition huile, vinaigre, sel, poivre, pâtes, riz, sucre, café, thé et autre… Vous avez le nécessaire de base pour cuisiner ! La vaisselle est présente en grand nombre, nous avons pensé à tout, vous ne manquerez de rien.',
    q: 'Y a-t-il de quoi cuisiner sur place ?',
  },
];

export const contact = {
  address: '16 Grand Rue, 85710 La Garnache',
  email: 'contact@leclosdupetitsaintthomas.com',
  emailHref: 'mailto:contact@leclosdupetitsaintthomas.com',
  phone: '02 51 49 05 99',
  phoneHref: 'tel:+33251490599',
};

export const sitemapLinks: FooterLink[] = [
  { href: '/', label: 'Accueil' },
  { href: '/about', label: 'À propos' },
  { href: '/services', label: 'Services' },
  { href: '/activities', label: 'Activités' },
  { href: '/gallery', label: 'Galerie' },
  { href: '/contact', label: 'Contact' },
];

export const socialLinks: FooterLink[] = [
  {
    external: true,
    href: 'https://www.facebook.com/leclosdupetitsaintthomas',
    label: 'Facebook',
  },
  {
    external: true,
    href: 'https://www.instagram.com/leclosdupetitsaintthomas/',
    label: 'Instagram',
  },
];

export const fr: SiteContent = {
  activities,
  activityDetails,
  allActivityDetails,
  allServices,
  contact,
  extraActivityDetails,
  extraServices,
  faqs,
  fullGallery,
  galleryByHousing,
  galleryImages,
  housingDetails,
  housings,
  services,
  sitemapLinks,
  socialLinks,
};
