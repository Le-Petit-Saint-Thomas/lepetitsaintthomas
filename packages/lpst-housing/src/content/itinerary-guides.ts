// Standalone FR + EN Vendée itinerary guides under /activities/[slug],
// expanding the thin /activities page (previously 433 words for 7 places) into
// authoritative, trip-planning destination guides anchored at Le Clos du Petit Saint Thomas.

import type { HousingIntentPageData } from './intent-pages';

export type ItinerarySlug =
  | 'noirmoutier-passage-du-gois'
  | 'plages-saint-jean-de-monts'
  | 'puy-du-fou-cote-vendeenne'
  | 'marais-breton-nantes';

export interface ItineraryTeaser {
  readonly distance: string;
  readonly slug: ItinerarySlug;
  readonly summary: string;
  readonly title: string;
}

const FR_ITINERARIES: Record<ItinerarySlug, HousingIntentPageData> = {
  'marais-breton-nantes': {
    breadcrumbName: 'Marais Breton & Nantes',
    directAnswer:
      'Depuis Le Clos du Petit Saint Thomas à La Garnache, le Marais Breton Vendéen et le bocage commencent aux portes du bourg (randonnée, vélo, bourrines, Sallertaine à 10 min) tandis que Nantes se rejoint en 45 minutes en voiture (Château des Ducs de Bretagne, Machines de l’Île, Jardin des Plantes et aéroport Nantes Atlantique).',
    directAnswerLabel: 'Itinéraire nature & ville · 0 à 45 min du Clos',
    eyebrow: 'Aux portes du Marais Breton · 45 min de Nantes',
    faqHeading:
      'Questions fréquentes — Découvrir le Marais Breton et Nantes depuis La Garnache',
    faqs: [
      {
        a: 'Le Marais Breton Vendéen borde directement la commune de La Garnache : Sallertaine (île aux artisans et balades en canoë dans le marais) est à 10 minutes, et les bourrines traditionnelles ainsi que les marais salants s’explorent à vélo ou à pied toute l’année.',
        q: 'Que visiter dans le Marais Breton tout près du Clos ?',
      },
      {
        a: 'Comptez 45 minutes de route depuis le 16 Grand Rue à La Garnache jusqu’au centre historique de Nantes ou jusqu’à l’aéroport Nantes Atlantique.',
        q: 'Combien de temps faut-il pour rejoindre Nantes depuis La Garnache ?',
      },
      {
        a: 'Oui : en une journée depuis Le Clos, vous visitez les Machines de l’Île, le Château des Ducs de Bretagne et le Jardin des Plantes, avant de retrouver le calme de votre patio clos de 150 m² et du bain nordique en soirée.',
        q: 'Peut-on visiter Nantes en une journée pendant un séjour au Clos ?',
      },
    ],
    gallery: [
      {
        alt: 'Bourrine traditionnelle dans le Marais Breton Vendéen près de La Garnache',
        caption: 'Le Marais Breton Vendéen et ses bourrines à quelques minutes',
        src: '/photos/activities/marais-breton-bourrine.jpg',
      },
      {
        alt: 'La ville de Nantes à 45 minutes du Clos du Petit Saint Thomas',
        caption:
          'Nantes : Château des Ducs, Machines de l’Île & Jardin des Plantes (45 min)',
        src: '/photos/activities/nantes.jpg',
      },
      {
        alt: 'Patio et jardin du Clos du Petit Saint Thomas à La Garnache',
        caption:
          'Retour au calme au Clos du Petit Saint Thomas après vos visites',
        src: '/photos/housing/patio-gallery1.jpg',
      },
    ],
    heroAlt:
      'Le Marais Breton Vendéen et Nantes à proximité du Clos du Petit Saint Thomas',
    heroImage: '/photos/activities/marais-breton-bourrine.jpg',
    heroLine1: 'Marais Breton',
    heroLine2: '& Nantes',
    heroTagline:
      'Entre bourrines, pistes cyclables du marais, artisanat de Sallertaine et escapade culturelle à Nantes (45 min).',
    metaDescription:
      'Itinéraire Marais Breton Vendéen & Nantes depuis Le Clos du Petit Saint Thomas (La Garnache) : Sallertaine, bourrines, vélo nature et journée à Nantes (45 min).',
    metaTitle:
      'Guide Marais Breton Vendéen & Nantes — Séjour au Clos du Petit Saint Thomas',
    path: '/activities/marais-breton-nantes',
    relatedLinks: [
      {
        description:
          'Toutes les sorties autour de La Garnache en un coup d’œil.',
        href: '/activities',
        title: 'Aux alentours du Clos',
      },
      {
        description:
          'Traversez le Passage du Gois et explorez l’île de Noirmoutier (30 min).',
        href: '/activities/noirmoutier-passage-du-gois',
        title: 'Guide Noirmoutier & Passage du Gois',
      },
      {
        description: 'Réservez votre séjour de 7 à 19 personnes à La Garnache.',
        href: '/book',
        title: 'Réserver au Clos',
      },
    ],
    sections: [
      {
        heading:
          'Le Marais Breton Vendéen : nature préservée, canoë et patrimoine vivant',
        paragraphs: [
          'La Garnache se situe exactement à la charnière entre deux paysages emblématiques de la Vendée : le bocage verdoyant et le Marais Breton Vendéen. À quelques minutes en voiture ou à vélo, les canaux bordés de frênes têtards, les prairies humides riches en oiseaux migrateurs et les anciennes bourrines au toit de chaume offrent un dépaysement immédiat, loin de l’agitation estivale.',
          'À 10 minutes du Clos, la petite cité de caractère de Sallertaine rassemble des dizaines d’artisans d’art (potiers, luthiers, sculpteurs, souffleurs de verre) et propose des parcours paisibles en canoë sur la Route du Sel, accessibles aux familles comme aux groupes d’amis.',
        ],
      },
      {
        bullets: [
          'Matinée nature : balade à pied ou à vélo dans le Marais Breton, promenade en canoë à Sallertaine (10 min) ou visite de la Bourrine du Bois Juquaud à Saint-Hilaire-de-Riez.',
          'Halte gourmande : marché traditionnel de Challans (6 min) ou déjeuner au restaurant Le Petit Saint Thomas à La Garnache.',
          'Journée culturelle à Nantes (45 min) : l’Éléphant des Machines de l’Île, le Château des Ducs de Bretagne, le Passage Pommeraye et le Jardin des Plantes.',
        ],
        heading:
          'Nantes à 45 minutes : une escapade urbaine facile depuis votre gîte',
        paragraphs: [
          'Séjourner au Clos permet d’alterner journées océanes, nature sauvage du marais et escapade citadine à Nantes. Grâce à la proximité de l’axe Challans–Machecoul–Nantes (D32 / D95) et de l’aéroport Nantes Atlantique (45 min), c’est aussi un point de rendez-vous très pratique pour les cousinades et séminaires réunissant des participants venus de toute la France ou de l’étranger.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Le soir après votre escapade dans le Marais Breton ou à Nantes, retrouvez la cuisine 100 % fait-maison de David Bourmaud au Petit Saint Thomas (produits du Marais Breton et légumes bio de La Garnache).',
      ctaLabel: 'Découvrir la table du Petit Saint Thomas',
      heading: 'Savourez le terroir du Marais Breton au Petit Saint Thomas',
      href: 'https://lepetitsaintthomas.com/restaurant-gastronomique-noirmoutier-nantes',
    },
    table: {
      caption:
        'Temps de trajet Marais Breton & Nantes depuis Le Clos (La Garnache)',
      headers: ['Étape', 'Temps de route', 'À faire sur place'],
      rows: [
        [
          'Bourg de La Garnache & bocage',
          'Sur place',
          'Sentiers pédestres, commerces à pied, ruines du château',
        ],
        ['Challans', '6 min', 'Grand marché du mardi, producteurs maraîchins'],
        [
          'Sallertaine',
          '10 min',
          'Île aux artisans d’art, canoë Route du Sel, moulin à vent',
        ],
        [
          'Port du Bec & L’Époids (Bouin)',
          '20 min',
          'Port chinois vendéen, dégustation d’huîtres face à Noirmoutier',
        ],
        [
          'Nantes & Aéroport',
          '45 min',
          'Machines de l’Île, Château des Ducs, Jardin des Plantes',
        ],
      ],
    },
  },
  'noirmoutier-passage-du-gois': {
    breadcrumbName: 'Noirmoutier & Passage du Gois',
    directAnswer:
      'L’île de Noirmoutier et le légendaire Passage du Gois (chaussée submersible de 4,2 km accessible à marée basse) se situent à seulement 30 minutes du Clos du Petit Saint Thomas à La Garnache. Planifiez la traversée 1h30 avant ou après la basse mer, explorez les marais salants, le Bois de la Chaize et le port de L’Herbaudière, puis rentrez au calme profiter du patio clos de 150 m², du sauna et du bain nordique.',
    directAnswerLabel: 'Itinéraire journée · 30 min du Clos',
    eyebrow: 'À 30 min du Clos · Route submersible · Marais salants',
    faqHeading:
      'Questions fréquentes — Visiter Noirmoutier et le Passage du Gois depuis Le Clos',
    faqs: [
      {
        a: 'Le Passage du Gois est praticable environ 1h30 avant et 1h30 après l’horaire de marée basse. Vérifiez toujours l’annuaire des marées avant de partir ; à marée haute, le pont gratuit de Noirmoutier (à 30 min du Clos) reste ouvert 24h/24.',
        q: 'À quelle heure traverser le Passage du Gois en toute sécurité ?',
      },
      {
        a: 'En 1 journée depuis La Garnache : traversée du Gois le matin, découverte des marais salants et du village du Vieil, déjeuner ou pique-nique au Bois de la Chaize (plage des Dames), visite du château de Noirmoutier-en-l’Île, et retour par le pont en fin d’après-midi.',
        q: 'Quel itinéraire conseillez-vous pour une journée à Noirmoutier ?',
      },
      {
        a: 'Oui : l’embarcadère de Fromentine pour l’île d’Yeu se situe juste à côté du pont de Noirmoutier, à 30 minutes du Clos du Petit Saint Thomas.',
        q: 'Peut-on également rejoindre l’île d’Yeu depuis le même secteur ?',
      },
    ],
    gallery: [
      {
        alt: 'Traversée du Passage du Gois vers l’île de Noirmoutier à marée basse',
        caption:
          'Le Passage du Gois : 4,2 km de chaussée pavée découverte à marée basse',
        src: '/photos/service/gois-2.jpg',
      },
      {
        alt: 'L’île de Noirmoutier et ses marais salants en Vendée',
        caption:
          'Marais salants, Bois de la Chaize et villages blancs de Noirmoutier',
        src: '/photos/activities/noirmoutier.jpg',
      },
      {
        alt: 'Plateau d’huîtres et apéritif maison au Clos du Petit Saint Thomas',
        caption:
          'Au retour au Clos : huîtres de Vendée et détente dans le patio',
        src: '/photos/service/aperitifs-brunch.webp',
      },
    ],
    heroAlt:
      'Île de Noirmoutier et Passage du Gois à 30 minutes du Clos du Petit Saint Thomas',
    heroImage: '/photos/activities/noirmoutier.jpg',
    heroLine1: 'Noirmoutier &',
    heroLine2: 'le Gois',
    heroTagline:
      'Traversez la route qui disparaît sous la mer et explorez l’île aux mimosas à 30 minutes du Clos.',
    metaDescription:
      'Guide pratique pour visiter l’île de Noirmoutier et le Passage du Gois depuis Le Clos du Petit Saint Thomas (La Garnache, 30 min) : marées, marais salants, Bois de la Chaize & Île d’Yeu.',
    metaTitle:
      'Guide Noirmoutier & Passage du Gois (30 min) — Le Clos du Petit Saint Thomas',
    path: '/activities/noirmoutier-passage-du-gois',
    relatedLinks: [
      {
        description:
          'Réservez un gîte 4★ de 7 à 19 pers. à 30 min de Noirmoutier.',
        href: '/gite-proche-noirmoutier-plages',
        title: 'Gîte proche Noirmoutier & plages',
      },
      {
        description: 'Plages de sable fin à 20 min du Clos.',
        href: '/activities/plages-saint-jean-de-monts',
        title: 'Guide plages Saint-Jean-de-Monts',
      },
      {
        description:
          'Consultez nos disponibilités directes sur le calendrier OpenPro.',
        href: '/book',
        title: 'Réserver votre séjour',
      },
    ],
    sections: [
      {
        heading:
          'Le Passage du Gois : une traversée mythique à 30 minutes de La Garnache',
        paragraphs: [
          'Reliant Beauvoir-sur-Mer à l’île de Noirmoutier, le Passage du Gois est l’un des sites naturels les plus spectaculaires de la côte atlantique : deux fois par jour, la mer se retire pour dévoiler 4,2 kilomètres de chaussée pavée bordée de balises refuges, paradis des pêcheurs à pied à la recherche de palourdes et de coques.',
          'Depuis Le Clos du Petit Saint Thomas, vous rejoignez l’entrée continentale du Gois en 30 minutes sans embouteillage. Si la marée est haute, le pont de Noirmoutier (gratuit) vous fait passer sur l’île tout aussi rapidement.',
        ],
      },
      {
        bullets: [
          'Marais salants & sauniers : observez la récolte estivale de la fleur de sel et du gros sel marin autour de Noirmoutier-en-l’Île.',
          'Bois de la Chaize & Plage des Dames : cabines de plage blanches, estacade historique, criques abritées et mimosas en fleurs dès février.',
          'Le Vieil & L’Herbaudière : venelles fleuries de roses trémières, maisons blanches aux volets bleus et port de pêche animé.',
          'Excursion Île d’Yeu (embarcadère de Fromentine à 30 min) : embarquez le matin pour découvrir la côte sauvage, le Vieux Château et Port-Joinville à vélo.',
        ],
        heading: 'Que voir sur l’île de Noirmoutier en une journée (ou deux)',
        paragraphs: [
          'Noirmoutier se découvre idéalement à vélo grâce à ses 80 km de pistes plates entre dunes, marais et petits ports. En rentrant à La Garnache en fin de journée, toute votre tribu retrouve les 7 salles de bain, le patio clos de 150 m², le sauna finlandais et le bain nordique du Clos.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Sur la route entre Noirmoutier et Nantes, profitez de la table Bib Gourmand Michelin du Petit Saint Thomas à La Garnache pour savourer Saint-Jacques, merlu de criée et huîtres fines claires de L’Époids.',
      ctaLabel: 'Réserver au Petit Saint Thomas',
      heading: 'Dîner gastronomique au retour de Noirmoutier',
      href: 'https://lepetitsaintthomas.com/restaurant-gastronomique-noirmoutier-nantes',
    },
    table: {
      caption: 'Repères pratiques pour votre journée Noirmoutier & Île d’Yeu',
      headers: ['Site', 'Distance du Clos', 'Conseil local'],
      rows: [
        [
          'Passage du Gois (Beauvoir-sur-Mer)',
          '30 min',
          'Traverser 1h30 avant/après basse mer ; bottes pour pêche à pied',
        ],
        [
          'Pont de Noirmoutier & Fromentine',
          '30 min',
          'Accès 24h/24 à Noirmoutier · Embarcadère bateaux Île d’Yeu',
        ],
        [
          'Noirmoutier-en-l’Île & Bois de la Chaize',
          '40 min',
          'Château médiéval, marais salants, Plage des Dames',
        ],
        [
          'Port de L’Herbaudière',
          '45 min',
          'Pointe nord-ouest de l’île, bateaux de pêche & balade côtière',
        ],
      ],
    },
  },
  'plages-saint-jean-de-monts': {
    breadcrumbName: 'Plages Saint-Jean-de-Monts & Saint-Gilles',
    directAnswer:
      'Les premières plages de l’océan Atlantique se trouvent à 20 minutes du Clos du Petit Saint Thomas : 8 km de sable fin en pente douce à Saint-Jean-de-Monts, la corniche et le port de pêche de Saint-Gilles-Croix-de-Vie à 25 minutes, et la grande baie des Sables-d’Olonne à 1 heure — avec pistes cyclables en forêt domaniale et sports nautiques toute l’année.',
    directAnswerLabel: 'Itinéraire plages · 20 à 25 min du Clos',
    eyebrow: '20 min Saint-Jean-de-Monts · 25 min Saint-Gilles-Croix-de-Vie',
    faqHeading:
      'Questions fréquentes — Plages et côte vendéenne près de La Garnache',
    faqs: [
      {
        a: 'Saint-Jean-de-Monts est la station la plus proche (20 minutes en voiture) avec 8 km de plages de sable fin idéales pour les familles et les enfants grâce à leur pente très douce.',
        q: 'Quelle est la plage la plus proche du Clos du Petit Saint Thomas ?',
      },
      {
        a: 'Saint-Gilles-Croix-de-Vie (25 min) séduit par son port de pêche authentique (capitale de la sardine), ses marchés quotidiens en saison, sa Grande Plage pour le surf et les sentiers de la corniche vendéenne à Saint-Hilaire-de-Riez.',
        q: 'Pourquoi aller également à Saint-Gilles-Croix-de-Vie ?',
      },
      {
        a: 'Oui : char à voile à marée basse à Saint-Jean-de-Monts, surf et paddle à Saint-Gilles-Croix-de-Vie, golf 18 trous entre pins et océan, et des dizaines de kilomètres de Vélodyssée en forêt domaniale.',
        q: 'Quelles activités nautiques et plein air pratiquer sur cette côte ?',
      },
    ],
    gallery: [
      {
        alt: 'Plages de sable fin de Saint-Jean-de-Monts à 20 minutes du Clos',
        caption:
          'Saint-Jean-de-Monts : 8 km de sable fin et forêt de pins (20 min)',
        src: '/photos/activities/plages.jpg',
      },
      {
        alt: 'Port de Saint-Gilles-Croix-de-Vie en Vendée à 25 minutes du Clos',
        caption:
          'Saint-Gilles-Croix-de-Vie : port de pêche et marchés côtiers (25 min)',
        src: '/photos/service/saint-gilles-croix-de-vie.webp',
      },
      {
        alt: 'Grand air et plages sauvages de la côte vendéenne',
        caption:
          'Grands espaces océans, dunes et pistes cyclables de la Vélodyssée',
        src: '/photos/activities/grand-air-plage-la-terriere.webp',
      },
    ],
    heroAlt:
      'Plages de Saint-Jean-de-Monts et Saint-Gilles-Croix-de-Vie proches du Clos du Petit Saint Thomas',
    heroImage: '/photos/activities/plages.jpg',
    heroLine1: 'Plages &',
    heroLine2: 'côte vendéenne',
    heroTagline:
      'Saint-Jean-de-Monts à 20 min, Saint-Gilles-Croix-de-Vie à 25 min : sable fin, pins maritimes et ports de pêche.',
    metaDescription:
      'Guide des plages près du Clos du Petit Saint Thomas (La Garnache) : Saint-Jean-de-Monts (20 min), Saint-Gilles-Croix-de-Vie (25 min), corniche vendéenne, vélo et surf.',
    metaTitle:
      'Guide Plages de Saint-Jean-de-Monts & Saint-Gilles (20–25 min) — Le Clos',
    path: '/activities/plages-saint-jean-de-monts',
    relatedLinks: [
      {
        description: 'Gîte 4★ de 7 à 19 pers. à 20 min des plages vendéennes.',
        href: '/gite-proche-noirmoutier-plages',
        title: 'Séjourner près des plages & Noirmoutier',
      },
      {
        description:
          'Détendez-vous au sauna et au bain nordique après la plage.',
        href: '/gite-sauna-bain-nordique-vendee',
        title: 'Sauna finlandais & bain nordique',
      },
      {
        description: 'Consultez nos disponibilités en direct.',
        href: '/book',
        title: 'Réserver au Clos',
      },
    ],
    sections: [
      {
        heading:
          'Saint-Jean-de-Monts (20 min) : le paradis des familles, du vélo et du char à voile',
        paragraphs: [
          'À vingt minutes de route de La Garnache, Saint-Jean-de-Monts déroule huit kilomètres de plages de sable blond bordées d’une vaste forêt domaniale de pins maritimes et de chênes verts. L’estacade emblématique, les plages surveillées à faible dénivelé et l’immense estran à marée basse en font l’une des plages les plus sûres et les plus familiales de Vendée.',
          'Les amateurs de grand air y trouvent également le golf 18 trous entre pins et océan, le char à voile, la thalasso et des boucles cyclables ombragées reliées à la Vélodyssée.',
        ],
      },
      {
        bullets: [
          'Saint-Gilles-Croix-de-Vie (25 min) : port de pêche labellisé Site Remarquable du Goût pour sa sardine, ateliers conserverie, vieux quartiers du Maroc et Grande Plage idéale pour le surf.',
          'Corniche Vendéenne (Saint-Hilaire-de-Riez, 25 min) : sentier côtier spectaculaire de 3 km entre rochers sculptés (Trou du Diable, Cinq Pineaux) et criques.',
          'Les Sables-d’Olonne (1 h) : remblai historique, quartier de l’Île Penotte, port du Vendée Globe et criée fournisseuse du Petit Saint Thomas.',
        ],
        heading:
          'Saint-Gilles-Croix-de-Vie (25 min) : charme maritime et criée vendéenne',
        paragraphs: [
          'À cinq minutes plus au sud, Saint-Gilles-Croix-de-Vie mêle vie portuaire authentique, marchés animés et vagues prisées des surfeurs. De retour au Clos en fin de journée, un plateau plancha bio (120 €) sur le brasero du patio clos de 150 m² prolonge l’air iodé en toute intimité.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Les poissons sauvages servis au Petit Saint Thomas proviennent directement des criées de Saint-Gilles-Croix-de-Vie et des Sables-d’Olonne. Réservez votre table à pied depuis Le Clos.',
      ctaLabel: 'Consulter la carte du Petit Saint Thomas',
      heading: 'De la criée de Saint-Gilles à votre assiette à La Garnache',
      href: 'https://lepetitsaintthomas.com/menu',
    },
    table: {
      caption: 'Les plus belles plages et stations accessibles depuis Le Clos',
      headers: ['Plage / Station', 'Distance du Clos', 'Ambiance & activités'],
      rows: [
        [
          'Saint-Jean-de-Monts',
          '20 min',
          '8 km de sable fin, familles, char à voile, golf, forêt',
        ],
        [
          'Notre-Dame-de-Monts',
          '22 min',
          'Dunes sauvages, Biotopia, forêts de pins',
        ],
        [
          'Saint-Gilles-Croix-de-Vie',
          '25 min',
          'Port de pêche, surf, marchés, conserverie de sardines',
        ],
        [
          'Corniche de Saint-Hilaire-de-Riez',
          '25 min',
          'Balade sur falaises, criques et marais salants',
        ],
        [
          'Les Sables-d’Olonne',
          '1 h',
          'Grande baie, Vendée Globe, criée & quartier Penotte',
        ],
      ],
    },
  },
  'puy-du-fou-cote-vendeenne': {
    breadcrumbName: 'Puy du Fou & Côte vendéenne',
    directAnswer:
      'À 1 heure de route du Puy du Fou et 20 minutes des plages de Saint-Jean-de-Monts (30 min de Noirmoutier), Le Clos du Petit Saint Thomas à La Garnache est l’hébergement 4 étoiles idéal pour les familles et groupes de 7 à 19 personnes qui souhaitent combiner une grande journée au Puy du Fou avec des vacances balnéaires, un sauna finlandais et un bain nordique.',
    directAnswerLabel: 'Double séjour · 1 h Puy du Fou + 20 min océan',
    eyebrow: '1 h du Puy du Fou · 20 min des plages · 7 à 19 personnes',
    faqHeading:
      'Questions fréquentes — Combiner Puy du Fou et plages depuis Le Clos',
    faqs: [
      {
        a: 'Comptez environ 1 heure de voiture depuis Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache) jusqu’aux parkings du Puy du Fou (Les Epesses).',
        q: 'À quelle distance se trouve le Puy du Fou depuis La Garnache ?',
      },
      {
        a: 'Dormir près de la côte à La Garnache évite de changer d’hébergement : sur un séjour de 4 à 7 nuits, vous consacrez 1 à 2 journées complètes au Puy du Fou et profitez le reste du temps des plages (20 min), de Noirmoutier (30 min), du sauna et du bain nordique.',
        q: 'Pourquoi choisir un grand gîte près de la côte pour visiter le Puy du Fou ?',
      },
      {
        a: 'Oui : nos deux maisons disposent d’arrivées autonomes par boîte à clés (idéal si vous rentrez tard après la Cinéscénie ou Les Noces de Feu), de 6 chambres confortables et de 7 salles de bain pour repartir reposés le lendemain.',
        q: 'Peut-on rentrer tard le soir après la Cinéscénie ou Les Noces de Feu ?',
      },
    ],
    gallery: [
      {
        alt: 'Spectacles du Puy du Fou à 1 heure du Clos du Petit Saint Thomas',
        caption:
          'Le Puy du Fou — plusieurs fois élu meilleur parc du monde (1 h)',
        src: '/photos/activities/puy-du-fou.jpg',
      },
      {
        alt: 'Plages vendéennes à 20 minutes du Clos du Petit Saint Thomas',
        caption:
          'Alternez grand parc historique et plages atlantiques à 20 min',
        src: '/photos/activities/plages.jpg',
      },
      {
        alt: 'Sauna finlandais du Clos pour récupérer après une journée au Puy du Fou',
        caption:
          'Récupération garantie au sauna ou dans le bain nordique le lendemain',
        src: '/photos/service/sauna.jpg',
      },
    ],
    heroAlt:
      'Le Puy du Fou et la côte vendéenne depuis Le Clos du Petit Saint Thomas',
    heroImage: '/photos/activities/puy-du-fou.jpg',
    heroLine1: 'Puy du Fou',
    heroLine2: '& Océan',
    heroTagline:
      'Combinez la magie du Puy du Fou (1 h) avec l’air marin de la côte vendéenne (20 min) dans un gîte 4★ pour 7 à 19 personnes.',
    metaDescription:
      'Grand gîte 4★ en Vendée pour visiter le Puy du Fou (1 h) et profiter des plages (20 min) et de Noirmoutier (30 min) : 7, 12 ou 19 couchages au Clos du Petit Saint Thomas.',
    metaTitle:
      'Guide Puy du Fou & Côte vendéenne (1 h du parc) — Le Clos du Petit Saint Thomas',
    path: '/activities/puy-du-fou-cote-vendeenne',
    relatedLinks: [
      {
        description:
          '7, 12 ou 19 couchages, 6 chambres, 7 SdB pour toute la famille.',
        href: '/grand-gite-groupe-vendee',
        title: 'Grand gîte de groupe 4★ en Vendée',
      },
      {
        description:
          'Découvrez les plages à 20 min pour équilibrer votre semaine.',
        href: '/activities/plages-saint-jean-de-monts',
        title: 'Guide plages de Vendée',
      },
      {
        description:
          'Commandez votre panier petit déjeuner maison avant de partir au parc.',
        href: '/services',
        title: 'Petits déjeuners & repas livrés',
      },
    ],
    sections: [
      {
        heading:
          'L’idée maline pour les familles et groupes : un seul gîte 4★ pour le Puy du Fou ET la mer',
        paragraphs: [
          'Beaucoup de familles et de groupes d’amis hésitent entre loger dans le bocage près des Epesses ou sur la côte vendéenne. À 1 heure de route du Puy du Fou, 20 minutes des plages de Saint-Jean-de-Monts et 30 minutes de Noirmoutier, Le Clos du Petit Saint Thomas permet de vivre le meilleur des deux mondes sans jamais refaire ses valises.',
          'Après une journée intense entre Le Signe du Triomphe, Le Bal des Oiseaux Fantômes, Le Dernier Panache et le spectacle nocturne, toute la tribu retrouve son propre chez-soi — 6 chambres, 7 salles de bain et des lits confortables — avant de s’offrir le lendemain une matinée paisible au panier petit déjeuner maison (livré à 8h, 9h ou 10h) suivie de la plage ou du bain nordique.',
        ],
      },
      {
        bullets: [
          'Jour 1 : arrivée au Clos à partir de 15h, installation dans le patio clos de 150 m², sauna ou bain nordique et dîner au Petit Saint Thomas (ou cocotte livrée).',
          'Jour 2 : grande journée au Puy du Fou (départ 8h30 après un panier petit déjeuner maison, spectacle nocturne inclus).',
          'Jour 3 : matinée détente au Clos puis après-midi plages à Saint-Jean-de-Monts (20 min) ou Saint-Gilles-Croix-de-Vie (25 min).',
          'Jour 4 : traversée du Passage du Gois à marée basse et découverte de l’île de Noirmoutier (30 min).',
        ],
        heading: 'Exemple d’itinéraire 4 jours Puy du Fou + Côte vendéenne',
        paragraphs: [
          'Pensez à réserver vos billets du Puy du Fou et de la Cinéscénie plusieurs semaines à l’avance en saison estivale, et signalez-nous vos horaires de départ si vous souhaitez un petit déjeuner matinal ou un repas froid prêt à votre retour.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Avant ou après votre journée au Puy du Fou, offrez à votre famille un vrai repas fait maison à la table Bib Gourmand du Petit Saint Thomas ou commandez nos cocottes (20 €–75 €) prêtes à réchauffer à votre retour.',
      ctaLabel: 'Découvrir Le Petit Saint Thomas',
      heading: 'Repas maison avant ou après le Puy du Fou',
      href: 'https://lepetitsaintthomas.com/',
    },
    table: {
      caption: 'Équilibre idéal d’un séjour Puy du Fou + Océan au Clos',
      headers: ['Étape', 'Trajet depuis Le Clos', 'Durée conseillée'],
      rows: [
        [
          'Puy du Fou (Les Epesses)',
          '1 h',
          '1 à 2 journées + spectacle nocturne',
        ],
        [
          'Saint-Jean-de-Monts (plages)',
          '20 min',
          'Demi-journée ou journée plage & vélo',
        ],
        [
          'Noirmoutier & Passage du Gois',
          '30 min',
          '1 journée marais salants & plages',
        ],
        [
          'Marais Breton & Sallertaine',
          '10 min',
          'Demi-journée canoë, artisans & nature',
        ],
      ],
    },
  },
};

const EN_ITINERARIES: Record<ItinerarySlug, HousingIntentPageData> = {
  'marais-breton-nantes': {
    breadcrumbName: 'Marais Breton & Nantes',
    directAnswer:
      'From Le Clos du Petit Saint Thomas in La Garnache, the unspoilt Marais Breton Vendéen wetlands and bocage trails start right outside the village (artisan island of Sallertaine 10 min away), while vibrant Nantes — Château des Ducs de Bretagne, Les Machines de l’Île, Botanical Gardens and Nantes Atlantique Airport — is just 45 minutes north.',
    directAnswerLabel: 'Nature & City Guide · 0 to 45 min from Le Clos',
    eyebrow: 'Marais Breton on your doorstep · 45 min from Nantes',
    faqHeading:
      'Frequently asked questions — Exploring Marais Breton & Nantes from Le Clos',
    faqs: [
      {
        a: 'La Garnache borders the Marais Breton wetlands: Sallertaine (artisan village and calm canoe trails along the Salt Route) is 10 minutes away, and traditional thatched bourrines and cycling paths are right nearby.',
        q: 'What is there to see in the Marais Breton near La Garnache?',
      },
      {
        a: 'Central Nantes and Nantes Atlantique Airport are both a 45-minute drive from 16 Grand Rue in La Garnache.',
        q: 'How far is Nantes and Nantes Airport from Le Clos?',
      },
      {
        a: 'Yes — a day trip easily covers Les Machines de l’Île (home of the Giant Mechanical Elephant), the Château des Ducs de Bretagne and the Jardin des Plantes before returning to the quiet 150 m² patio and Nordic bath.',
        q: 'Is Nantes easy to visit as a day trip from Le Clos?',
      },
    ],
    gallery: [
      {
        alt: 'Traditional thatched bourrine in the Marais Breton Vendéen',
        caption:
          'Marais Breton wetlands and traditional bourrines minutes away',
        src: '/photos/activities/marais-breton-bourrine.jpg',
      },
      {
        alt: 'Nantes city centre 45 minutes from Le Clos du Petit Saint Thomas',
        caption: 'Nantes: Château des Ducs & Les Machines de l’Île (45 min)',
        src: '/photos/activities/nantes.jpg',
      },
      {
        alt: 'Quiet walled patio at Le Clos du Petit Saint Thomas',
        caption: 'Peaceful evening return to Le Clos’s 150 m² patio',
        src: '/photos/housing/patio-gallery1.jpg',
      },
    ],
    heroAlt:
      'Marais Breton Vendéen and Nantes near Le Clos du Petit Saint Thomas',
    heroImage: '/photos/activities/marais-breton-bourrine.jpg',
    heroLine1: 'Marais Breton',
    heroLine2: '& Nantes',
    heroTagline:
      'Thatched bourrines, peaceful wetland cycling, Sallertaine’s artisans (10 min) and cultural day trips to Nantes (45 min).',
    metaDescription:
      'Marais Breton Vendéen & Nantes day-trip guide from Le Clos du Petit Saint Thomas (La Garnache): Sallertaine artisans, canoeing, wetlands and Nantes (45 min).',
    metaTitle:
      'Marais Breton & Nantes Itinerary Guide — Le Clos du Petit Saint Thomas',
    path: '/activities/marais-breton-nantes',
    relatedLinks: [
      {
        description: 'All Vendée highlights around La Garnache.',
        href: '/activities',
        title: 'Around Le Clos',
      },
      {
        description: 'Tidal Passage du Gois and Île de Noirmoutier (30 min).',
        href: '/activities/noirmoutier-passage-du-gois',
        title: 'Noirmoutier & Passage du Gois guide',
      },
      {
        description: 'Book direct for 7, 12 or 19 guests.',
        href: '/book',
        title: 'Book your stay',
      },
    ],
    sections: [
      {
        heading:
          'The Marais Breton Vendéen: wildlife, canoeing and heritage crafts',
        paragraphs: [
          'La Garnache sits right where the lush Vendée bocage meets the coastal salt marshes of the Marais Breton. Ten minutes away, the historic artisan village of Sallertaine hosts dozens of craft workshops and tranquil family-friendly canoe routes along the ancient Salt Route.',
        ],
      },
      {
        bullets: [
          'Sallertaine (10 min): independent potters, glassblowers, wooden windmill and peaceful marsh canoeing.',
          'Port du Bec & L’Époids (20 min): picturesque wooden-stilt oyster harbour overlooking Noirmoutier.',
          'Nantes (45 min): Les Machines de l’Île, Château des Ducs de Bretagne, Passage Pommeraye and direct flights at Nantes Atlantique Airport.',
        ],
        heading: 'Cultural Nantes just 45 minutes north',
        paragraphs: [
          'Blending quiet wetland mornings with an afternoon in Nantes — France’s creative western capital — gives families and international visitors rich variety without changing accommodation.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Taste Marais Breton produce back in La Garnache at our Michelin Bib Gourmand sister restaurant Le Petit Saint Thomas — steps from your gîte.',
      ctaLabel: 'Discover Le Petit Saint Thomas',
      heading: 'Savour local Marais Breton gastronomy on foot',
      href: 'https://lepetitsaintthomas.com/en/restaurant-gastronomique-noirmoutier-nantes',
    },
    table: {
      caption: 'Marais Breton & Nantes driving times from Le Clos',
      headers: ['Stop', 'Drive time', 'Highlights'],
      rows: [
        [
          'La Garnache & bocage',
          'On site',
          'Walking trails, village bakery & château ruins',
        ],
        ['Challans', '6 min', 'Traditional market & local farm produce'],
        [
          'Sallertaine',
          '10 min',
          'Artisan workshops, Salt Route canoeing & windmill',
        ],
        [
          'Port du Bec & L’Époids',
          '20 min',
          'Oyster port facing Île de Noirmoutier',
        ],
        [
          'Nantes & Airport',
          '45 min',
          'Machines de l’Île, Château des Ducs & flights',
        ],
      ],
    },
  },
  'noirmoutier-passage-du-gois': {
    breadcrumbName: 'Noirmoutier & Passage du Gois',
    directAnswer:
      'Île de Noirmoutier and the world-famous Passage du Gois — a 4.2 km tidal causeway emerging twice daily at low tide — lie just 30 minutes from Le Clos du Petit Saint Thomas in La Garnache. Cross within 1h30 of low tide, cycle through salt marshes and the Bois de la Chaize, and return to your private 150 m² patio, sauna and wood-fired Nordic bath.',
    directAnswerLabel: 'Day-Trip Guide · 30 min from Le Clos',
    eyebrow: '30 min from Le Clos · Tidal causeway · Salt marshes',
    faqHeading:
      'Frequently asked questions — Visiting Noirmoutier & Passage du Gois',
    faqs: [
      {
        a: 'The Passage du Gois is passable roughly 1h30 before and 1h30 after low tide. Always check official tide tables before crossing; at high tide, the free Noirmoutier bridge (also 30 minutes from Le Clos) is open 24/7.',
        q: 'When is it safe to drive across the Passage du Gois?',
      },
      {
        a: 'Cross the Gois in the morning, explore the salt marshes and whitewashed village of Le Vieil, picnic or swim at Plage des Dames in the Bois de la Chaize, visit Noirmoutier’s medieval castle, and return over the bridge.',
        q: 'What is the best one-day itinerary on Île de Noirmoutier?',
      },
      {
        a: 'Yes — the Fromentine ferry terminal for Île d’Yeu sits right beside the Noirmoutier bridge, 30 minutes from Le Clos.',
        q: 'Can we also take a day trip to Île d’Yeu?',
      },
    ],
    gallery: [
      {
        alt: 'Tidal Passage du Gois road to Île de Noirmoutier at low tide',
        caption: 'Passage du Gois: 4.2 km tidal causeway at low tide',
        src: '/photos/service/gois-2.jpg',
      },
      {
        alt: 'Île de Noirmoutier salt marshes and beaches in Vendée',
        caption:
          'Salt marshes, Bois de la Chaize & whitewashed island villages',
        src: '/photos/activities/noirmoutier.jpg',
      },
      {
        alt: 'Vendée oysters and aperitif board at Le Clos',
        caption: 'Freshly shucked Vendée oysters delivered back at Le Clos',
        src: '/photos/service/aperitifs-brunch.webp',
      },
    ],
    heroAlt: 'Île de Noirmoutier and Passage du Gois 30 minutes from Le Clos',
    heroImage: '/photos/activities/noirmoutier.jpg',
    heroLine1: 'Noirmoutier &',
    heroLine2: 'the Gois',
    heroTagline:
      'Cross the road that vanishes beneath the Atlantic and explore the Mimosa Island 30 minutes from Le Clos.',
    metaDescription:
      'Visitor guide to Île de Noirmoutier and the tidal Passage du Gois from Le Clos du Petit Saint Thomas (30 min): tide tips, salt marshes, Plage des Dames & Île d’Yeu ferry.',
    metaTitle: 'Île de Noirmoutier & Passage du Gois Guide (30 min) — Le Clos',
    path: '/activities/noirmoutier-passage-du-gois',
    relatedLinks: [
      {
        description:
          '4★ heritage gîtes for 7 to 19 guests 30 minutes from Noirmoutier.',
        href: '/gite-proche-noirmoutier-plages',
        title: 'Luxury gîte near Noirmoutier',
      },
      {
        description: 'Wide sandy Atlantic beaches 20 minutes away.',
        href: '/activities/plages-saint-jean-de-monts',
        title: 'Saint-Jean-de-Monts beaches guide',
      },
      {
        description: 'Book direct with live OpenPro availability.',
        href: '/book',
        title: 'Book your Vendée stay',
      },
    ],
    sections: [
      {
        heading: 'Crossing the legendary Passage du Gois (30 min from Le Clos)',
        paragraphs: [
          'Linking Beauvoir-sur-Mer to Île de Noirmoutier, the Passage du Gois is one of France’s most memorable coastal landmarks: twice daily, the retreating tide unveils 4.2 km of cobbled causeway dotted with rescue towers and clam gatherers. From Le Clos in La Garnache, you reach the causeway or the free island bridge in 30 minutes.',
        ],
      },
      {
        bullets: [
          'Salt marshes: watch traditional sauniers harvest fleur de sel in summer.',
          'Bois de la Chaize & Plage des Dames: iconic white beach huts, wooden jetty, sheltered coves and winter mimosa blooms.',
          'Le Vieil & L’Herbaudière: hollyhock-lined lanes, blue-shuttered cottages and working fishing harbour.',
          'Île d’Yeu day trip (Fromentine ferry, 30 min): cycle around a rugged, wild Atlantic island for the day.',
        ],
        heading: 'Making the most of Île de Noirmoutier',
        paragraphs: [
          'Flat and peaceful with 80 km of cycle paths, Noirmoutier rewards slow exploration before returning to Le Clos’s 7 bathrooms, walled 150 m² patio and Michelin Bib Gourmand dining just up the street.',
        ],
      },
    ],
    sisterCallout: {
      body: 'End your Noirmoutier excursion with Michelin Bib Gourmand Atlantic seafood at Le Petit Saint Thomas in La Garnache — scallops, wild hake and L’Époids oysters.',
      ctaLabel: 'Book Le Petit Saint Thomas',
      heading: 'Fine dining back in La Garnache after Noirmoutier',
      href: 'https://lepetitsaintthomas.com/en/restaurant-gastronomique-noirmoutier-nantes',
    },
    table: {
      caption: 'Noirmoutier & Île d’Yeu practical distances from Le Clos',
      headers: ['Highlight', 'Drive time', 'Local tip'],
      rows: [
        [
          'Passage du Gois',
          '30 min',
          'Cross within 1h30 of low tide; check tide tables',
        ],
        [
          'Noirmoutier bridge & Fromentine',
          '30 min',
          '24/7 bridge access & Île d’Yeu ferry terminal',
        ],
        [
          'Noirmoutier-en-l’Île & Plage des Dames',
          '40 min',
          'Castle, salt marshes & iconic beach cabins',
        ],
        [
          'L’Herbaudière fishing port',
          '45 min',
          'North-western tip, harbour cafés & coastal walk',
        ],
      ],
    },
  },
  'plages-saint-jean-de-monts': {
    breadcrumbName: 'Saint-Jean-de-Monts & Saint-Gilles Beaches',
    directAnswer:
      'Vendée’s golden Atlantic beaches start just 20 minutes from Le Clos du Petit Saint Thomas: 8 km of gently shelving family sand at Saint-Jean-de-Monts, the lively fishing port and surf beach of Saint-Gilles-Croix-de-Vie at 25 minutes, and Les Sables-d’Olonne at 1 hour — framed by pine-forest cycle paths along the Vélodyssée.',
    directAnswerLabel: 'Beach Guide · 20 to 25 min from Le Clos',
    eyebrow: '20 min Saint-Jean-de-Monts · 25 min Saint-Gilles-Croix-de-Vie',
    faqHeading:
      'Frequently asked questions — Vendée Atlantic beaches near Le Clos',
    faqs: [
      {
        a: 'Saint-Jean-de-Monts is 20 minutes away and offers 8 km of wide, gently shelving sandy beaches that are among the safest in western France for children.',
        q: 'Which beach is closest to Le Clos du Petit Saint Thomas?',
      },
      {
        a: 'Saint-Gilles-Croix-de-Vie (25 min) combines an authentic sardine-fishing harbour, vibrant coastal markets, great surf on the Grande Plage and dramatic cliff walks along the Corniche Vendéenne.',
        q: 'What makes Saint-Gilles-Croix-de-Vie worth visiting?',
      },
      {
        a: 'Sand yachting at low tide in Saint-Jean-de-Monts, surfing and paddleboarding in Saint-Gilles, 18-hole coastal golf through pine trees, and miles of shaded Vélodyssée cycling trails.',
        q: 'What outdoor and water sports are available nearby?',
      },
    ],
    gallery: [
      {
        alt: 'Saint-Jean-de-Monts sandy beach 20 minutes from Le Clos',
        caption:
          'Saint-Jean-de-Monts: 8 km of golden sand and pine forest (20 min)',
        src: '/photos/activities/plages.jpg',
      },
      {
        alt: 'Saint-Gilles-Croix-de-Vie fishing harbour 25 minutes from Le Clos',
        caption:
          'Saint-Gilles-Croix-de-Vie: fishing port & surf beach (25 min)',
        src: '/photos/service/saint-gilles-croix-de-vie.webp',
      },
      {
        alt: 'Wide Atlantic beaches of the Vendée coast',
        caption: 'Fresh Atlantic air, dunes and Vélodyssée cycling routes',
        src: '/photos/activities/grand-air-plage-la-terriere.webp',
      },
    ],
    heroAlt:
      'Saint-Jean-de-Monts and Saint-Gilles-Croix-de-Vie beaches near Le Clos du Petit Saint Thomas',
    heroImage: '/photos/activities/plages.jpg',
    heroLine1: 'Vendée',
    heroLine2: 'beaches',
    heroTagline:
      'Saint-Jean-de-Monts in 20 min, Saint-Gilles-Croix-de-Vie in 25 min: golden sand, pine forests and fishing ports.',
    metaDescription:
      'Vendée beaches guide from Le Clos du Petit Saint Thomas (La Garnache): Saint-Jean-de-Monts (20 min), Saint-Gilles-Croix-de-Vie (25 min), surfing, golf and coastal cycling.',
    metaTitle:
      'Saint-Jean-de-Monts & Saint-Gilles Beaches Guide (20–25 min) — Le Clos',
    path: '/activities/plages-saint-jean-de-monts',
    relatedLinks: [
      {
        description:
          'Luxury 4★ group gîtes 20 minutes from the Atlantic coast.',
        href: '/gite-proche-noirmoutier-plages',
        title: 'Stay near Vendée beaches & Noirmoutier',
      },
      {
        description: 'Warm up in our Finnish sauna and wood-fired Nordic bath.',
        href: '/gite-sauna-bain-nordique-vendee',
        title: 'Sauna & wood-fired Nordic bath',
      },
      {
        description: 'Check live availability and book direct.',
        href: '/book',
        title: 'Book your stay',
      },
    ],
    sections: [
      {
        heading:
          'Saint-Jean-de-Monts (20 min): family sand, pine forests and golf',
        paragraphs: [
          'Twenty minutes west of La Garnache, Saint-Jean-de-Monts stretches over eight kilometres of soft golden sand backed by fragrant maritime pines. Low tide unveils vast flats ideal for sand yachting, while the pine-lined cycle tracks make family biking effortless.',
        ],
      },
      {
        bullets: [
          'Saint-Gilles-Croix-de-Vie (25 min): famous sardine port, historic markets, surfing on Grande Plage.',
          'Corniche Vendéenne (25 min): 3 km coastal cliff walk dotted with rock formations and hidden coves.',
          'Les Sables-d’Olonne (1 hr): iconic Vendée Globe bay, seaside promenade and fish auction.',
        ],
        heading:
          'Saint-Gilles-Croix-de-Vie (25 min): maritime character & surfing',
        paragraphs: [
          'Pair a morning at the Saint-Gilles market and harbour with an afternoon surf session, then fire up Le Clos’s brasero or plancha in your private 150 m² walled patio.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Our sister restaurant Le Petit Saint Thomas buys wild coastal fish straight from the Saint-Gilles-Croix-de-Vie and Les Sables-d’Olonne auctions — a short stroll from Le Clos.',
      ctaLabel: 'View Le Petit Saint Thomas menu',
      heading: 'Fresh Atlantic catch steps from your gîte',
      href: 'https://lepetitsaintthomas.com/en/menu',
    },
    table: {
      caption: 'Atlantic beaches & coastal towns near Le Clos',
      headers: ['Beach / Town', 'Drive time', 'Best for'],
      rows: [
        [
          'Saint-Jean-de-Monts',
          '20 min',
          '8 km family sand, sand yachting, 18-hole golf',
        ],
        [
          'Notre-Dame-de-Monts',
          '22 min',
          'Wild dunes & shaded pine-forest trails',
        ],
        [
          'Saint-Gilles-Croix-de-Vie',
          '25 min',
          'Fishing harbour, surf beach & coastal markets',
        ],
        ['Corniche Vendéenne', '25 min', 'Scenic coastal cliff path & coves'],
        [
          'Les Sables-d’Olonne',
          '1 hr',
          'Grand bay, Vendée Globe harbour & seaside promenade',
        ],
      ],
    },
  },
  'puy-du-fou-cote-vendeenne': {
    breadcrumbName: 'Puy du Fou & Vendée Coast',
    directAnswer:
      'One hour from Puy du Fou and just 20 minutes from Atlantic beaches (30 minutes from Noirmoutier), Le Clos du Petit Saint Thomas in La Garnache is the ideal 4-star base for families and groups of 7 to 19 guests combining Europe’s top historical theme park with a relaxing seaside holiday, Finnish sauna and wood-fired Nordic bath.',
    directAnswerLabel: 'Twin-Centre Stay · 1 hr Puy du Fou + 20 min Ocean',
    eyebrow: '1 hr from Puy du Fou · 20 min from beaches · 7 to 19 guests',
    faqHeading:
      'Frequently asked questions — Combining Puy du Fou & Vendée beaches',
    faqs: [
      {
        a: 'Puy du Fou (Les Epesses) is approximately 1 hour’s drive from Le Clos du Petit Saint Thomas in La Garnache.',
        q: 'How far is Puy du Fou from Le Clos?',
      },
      {
        a: 'Staying in La Garnache lets your group enjoy one unpack-once base for 1–2 exhilarating days at Puy du Fou plus beaches (20 min), Noirmoutier (30 min), sauna and Nordic bath without splitting your holiday across two rentals.',
        q: 'Why stay near the coast when visiting Puy du Fou?',
      },
      {
        a: 'Yes — autonomous keybox access makes late-night returns after La Cinéscénie or Les Noces de Feu effortless, and 6 spacious bedrooms with 7 bathrooms ensure everyone wakes up rested.',
        q: 'Is late-night return after La Cinéscénie easy?',
      },
    ],
    gallery: [
      {
        alt: 'Puy du Fou historical park 1 hour from Le Clos',
        caption: 'Puy du Fou — repeatedly voted world’s best theme park (1 hr)',
        src: '/photos/activities/puy-du-fou.jpg',
      },
      {
        alt: 'Vendée beaches 20 minutes from Le Clos du Petit Saint Thomas',
        caption: 'Balance theme-park thrills with Atlantic beach days (20 min)',
        src: '/photos/activities/plages.jpg',
      },
      {
        alt: 'Finnish sauna at Le Clos for relaxing after Puy du Fou',
        caption: 'Unwind in the Finnish sauna & Nordic bath the next morning',
        src: '/photos/service/sauna.jpg',
      },
    ],
    heroAlt:
      'Puy du Fou and the Vendée coast from Le Clos du Petit Saint Thomas',
    heroImage: '/photos/activities/puy-du-fou.jpg',
    heroLine1: 'Puy du Fou',
    heroLine2: '& Coast',
    heroTagline:
      'Combine Europe’s most acclaimed historical park (1 hr) with Vendée beaches (20 min) in a 4★ gîte for 7–19 guests.',
    metaDescription:
      '4-star group gîte in Vendée 1 hour from Puy du Fou and 20 min from Atlantic beaches: 7, 12 or 19 guests at Le Clos du Petit Saint Thomas with sauna & Nordic bath.',
    metaTitle: 'Puy du Fou & Vendée Coast Guide (1 hr from the park) — Le Clos',
    path: '/activities/puy-du-fou-cote-vendeenne',
    relatedLinks: [
      {
        description:
          '7, 12 or 19 sleeping spaces across 6 bedrooms & 7 bathrooms.',
        href: '/grand-gite-groupe-vendee',
        title: '4★ group gîte in Vendée',
      },
      {
        description: 'Plan your beach days 20 minutes from Le Clos.',
        href: '/activities/plages-saint-jean-de-monts',
        title: 'Vendée beaches guide',
      },
      {
        description:
          'Order homemade breakfast baskets before your early park start.',
        href: '/services',
        title: 'Homemade breakfasts & catering',
      },
    ],
    sections: [
      {
        heading:
          'One 4-star heritage house for both Puy du Fou and the Atlantic Ocean',
        paragraphs: [
          'Families and multi-generational groups visiting Vendée often want both the spectacle of Puy du Fou and sunny Atlantic beaches. Positioned 1 hour from Puy du Fou, 20 minutes from Saint-Jean-de-Monts and 30 minutes from Noirmoutier, Le Clos du Petit Saint Thomas lets everyone unpack once and enjoy the whole region at their own pace.',
        ],
      },
      {
        bullets: [
          'Day 1: Arrive from 15:00, unwind in the 150 m² patio, Finnish sauna & wood-fired Nordic bath, dine at Le Petit Saint Thomas.',
          'Day 2: Full day at Puy du Fou (start with a homemade breakfast basket delivered at 08:00, stay for the evening show).',
          'Day 3: Slow morning followed by Saint-Jean-de-Monts beach (20 min) or Saint-Gilles-Croix-de-Vie (25 min).',
          'Day 4: Cross the Passage du Gois at low tide and explore Île de Noirmoutier (30 min).',
        ],
        heading: 'Suggested 4-day Puy du Fou + Vendée Coast itinerary',
        paragraphs: [
          'Book Puy du Fou and Cinéscénie tickets well ahead in peak summer, and let us know if you would like chilled homemade cocottes waiting in your fridge for an effortless late-night supper.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Celebrate before or after Puy du Fou with Michelin Bib Gourmand dining at Le Petit Saint Thomas or chilled homemade cocottes (€20–€75) ready to reheat when you return.',
      ctaLabel: 'Discover Le Petit Saint Thomas',
      heading: 'Homemade gastronomy before or after Puy du Fou',
      href: 'https://lepetitsaintthomas.com/en',
    },
    table: {
      caption: 'Balancing Puy du Fou and coastal highlights from Le Clos',
      headers: ['Excursion', 'Drive from Le Clos', 'Recommended time'],
      rows: [
        ['Puy du Fou (Les Epesses)', '1 hr', '1 to 2 full days + evening show'],
        [
          'Saint-Jean-de-Monts beaches',
          '20 min',
          'Half-day or full beach & cycling day',
        ],
        [
          'Noirmoutier & Passage du Gois',
          '30 min',
          'Full day salt marshes & island beaches',
        ],
        [
          'Marais Breton & Sallertaine',
          '10 min',
          'Half-day canoeing & craft workshops',
        ],
      ],
    },
  },
};

export const ITINERARY_SLUGS: readonly ItinerarySlug[] = [
  'noirmoutier-passage-du-gois',
  'plages-saint-jean-de-monts',
  'puy-du-fou-cote-vendeenne',
  'marais-breton-nantes',
];

export const getItineraryPage = (
  locale: string,
  slug: ItinerarySlug
): HousingIntentPageData =>
  locale === 'en' ? EN_ITINERARIES[slug] : FR_ITINERARIES[slug];

export const getItineraryTeasers = (locale: string): ItineraryTeaser[] =>
  ITINERARY_SLUGS.map((slug) => {
    const page = getItineraryPage(locale, slug);

    return {
      distance: page.eyebrow,
      slug,
      summary: page.directAnswer,
      title: page.breadcrumbName,
    };
  });
