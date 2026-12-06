// Authoritative FR + EN non-brand intent pages for leclosdupetitsaintthomas.com.
// Every fact strictly matches ground truth: 7 / 12 / 19 guests, 6 bedrooms,
// 7 bathrooms, 30-seat dining room, 150 m² enclosed village-centre patio,
// 4-seat Finnish sauna, 4–6 seat wood-fired Nordic bath, 16 Grand Rue La Garnache.

export type HousingIntentSlug =
  | 'grand-gite-groupe-vendee'
  | 'gite-sauna-bain-nordique-vendee'
  | 'seminaire-privatisation-vendee'
  | 'gite-proche-noirmoutier-plages'
  | 'sejour-gastronomique-vendee';

export interface HousingIntentTable {
  readonly caption: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface HousingIntentSection {
  readonly bullets?: readonly string[];
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

export interface HousingIntentFaq {
  readonly a: string;
  readonly q: string;
}

export interface HousingIntentPageData {
  readonly breadcrumbName: string;
  readonly directAnswer: string;
  readonly directAnswerLabel: string;
  readonly eyebrow: string;
  readonly faqHeading: string;
  readonly faqs: readonly HousingIntentFaq[];
  readonly gallery: readonly {
    readonly alt: string;
    readonly caption: string;
    readonly src: string;
  }[];
  readonly heroAlt: string;
  readonly heroImage: string;
  readonly heroLine1: string;
  readonly heroLine2: string;
  readonly heroTagline: string;
  readonly metaDescription: string;
  readonly metaTitle: string;
  readonly path: string;
  readonly relatedLinks: readonly {
    readonly description: string;
    readonly href: string;
    readonly title: string;
  }[];
  readonly sections: readonly HousingIntentSection[];
  readonly sisterCallout: {
    readonly body: string;
    readonly ctaLabel: string;
    readonly heading: string;
    readonly href: string;
  };
  readonly table: HousingIntentTable;
}

const FR_HOUSING_INTENT: Record<HousingIntentSlug, HousingIntentPageData> = {
  'gite-proche-noirmoutier-plages': {
    breadcrumbName: 'Gîte proche Noirmoutier & plages',
    directAnswer:
      'Situé au 16 Grand Rue à La Garnache (Vendée), Le Clos du Petit Saint Thomas est un ensemble de deux gîtes de charme classés 4 étoiles (7, 12 ou 19 couchages) à 20 min des plages de Saint-Jean-de-Monts, 25 min de Saint-Gilles-Croix-de-Vie, 30 min de l’île de Noirmoutier et du Passage du Gois, 45 min de Nantes et 1 h du Puy du Fou — avec patio clos de 150 m², sauna finlandais et bain nordique au feu de bois.',
    directAnswerLabel: 'L’essentiel · Côte vendéenne & Noirmoutier',
    eyebrow: '20 min plages · 30 min Noirmoutier · 1 h Puy du Fou',
    faqHeading:
      'Questions fréquentes — Gîte proche de Noirmoutier et des plages vendéennes',
    faqs: [
      {
        a: 'L’île de Noirmoutier et le célèbre Passage du Gois se trouvent à 30 minutes en voiture du Clos du Petit Saint Thomas. Les plages de Saint-Jean-de-Monts sont à 20 minutes et le port de Saint-Gilles-Croix-de-Vie à 25 minutes.',
        q: 'À combien de minutes de Noirmoutier et des premières plages se situe Le Clos ?',
      },
      {
        a: 'Oui : vous profitez du calme d’un bourg historique avec toutes les commodités à pied (boulangerie, supermarché, pharmacie, restaurant Bib Gourmand), sans les embouteillages côtiers ni les tarifs surcotés du front de mer, tout en rejoignant l’océan en 20 minutes.',
        q: 'Pourquoi séjourner à La Garnache plutôt que directement sur la côte ou sur l’île ?',
      },
      {
        a: 'Oui. Le Puy du Fou est à 1 h de route du Clos, ce qui permet d’associer facilement une journée au parc à des journées plages à Saint-Jean-de-Monts, une excursion à Noirmoutier et des balades dans le Marais Breton.',
        q: 'Peut-on visiter à la fois Noirmoutier, les plages et le Puy du Fou depuis Le Clos ?',
      },
      {
        a: 'Le Clos propose trois formats modulables : L’Atelier d’Artistes jusqu’à 7 personnes (2 chambres, bain nordique), La Villa Arty jusqu’à 12 personnes (4 chambres, sauna) ou le Clos complet jusqu’à 19 personnes (6 chambres, 7 salles de bain, patio clos de 150 m²).',
        q: 'Quelle taille de groupe pouvez-vous accueillir près de Noirmoutier ?',
      },
    ],
    gallery: [
      {
        alt: 'Le passage du Gois reliant le continent à l’île de Noirmoutier, à 30 minutes du Clos',
        caption: 'Passage du Gois & île de Noirmoutier à 30 minutes',
        src: '/photos/service/gois-2.jpg',
      },
      {
        alt: 'Plages de Vendée proches de Saint-Jean-de-Monts, à 20 minutes de La Garnache',
        caption:
          'Plages de Saint-Jean-de-Monts à 20 min et Saint-Gilles à 25 min',
        src: '/photos/activities/plages.jpg',
      },
      {
        alt: 'Patio clos de 150 m² du Clos du Petit Saint Thomas à La Garnache',
        caption: 'Retour au calme dans le patio clos de 150 m² après la plage',
        src: '/photos/housing/patio.jpg',
      },
    ],
    heroAlt:
      'Gîte de charme 4 étoiles Le Clos du Petit Saint Thomas proche de Noirmoutier et des plages de Vendée',
    heroImage: '/photos/activities/noirmoutier.jpg',
    heroLine1: 'Gîte proche',
    heroLine2: 'Noirmoutier',
    heroTagline:
      'À 20 min des plages, 30 min de Noirmoutier et 1 h du Puy du Fou, un refuge 4★ pour 7 à 19 personnes.',
    metaDescription:
      'Louez un grand gîte de charme 4★ proche de Noirmoutier (30 min), Saint-Jean-de-Monts (20 min) et Challans (6 min). 7, 12 ou 19 personnes, patio 150 m², sauna & bain nordique.',
    metaTitle:
      'Gîte proche Noirmoutier & plages de Vendée (7 à 19 pers.) — Le Clos du Petit Saint Thomas',
    path: '/gite-proche-noirmoutier-plages',
    relatedLinks: [
      {
        description:
          'Itinéraire complet : marées du Gois, marais salants et plages de l’île.',
        href: '/activities/noirmoutier-passage-du-gois',
        title: 'Guide Noirmoutier & Passage du Gois',
      },
      {
        description:
          'Détail des 6 chambres, 7 salles de bain et 19 couchages du Clos.',
        href: '/grand-gite-groupe-vendee',
        title: 'Grand gîte de groupe en Vendée (19 pers.)',
      },
      {
        description:
          'Organisez une journée Puy du Fou depuis notre camp de base rétro-littoral.',
        href: '/activities/puy-du-fou-cote-vendeenne',
        title: 'Guide Puy du Fou & Côte vendéenne',
      },
    ],
    sections: [
      {
        heading:
          'Le camp de base idéal entre île de Noirmoutier, plages vendéennes et Marais Breton',
        paragraphs: [
          'Trouver un grand gîte de charme haut de gamme près de Noirmoutier ou de Saint-Jean-de-Monts capable d’héberger confortablement 7, 12 ou 19 personnes relève souvent du défi : sur la côte, les maisons familiales manquent de salles de bain privatives, de grands espaces communs ou d’intimité en haute saison. À La Garnache, sur la bande rétro-littorale à 6 minutes de Challans, Le Clos du Petit Saint Thomas offre l’équilibre parfait entre proximité océane et sérénité.',
          'Installés dans deux bâtisses de ville du XVIIᵉ siècle entièrement restaurées par des architectes (plus de 400 m² habitables autour d’un patio clos et arboré de 150 m² sans vis-à-vis), nos deux gîtes 4 étoiles vous placent à 20 minutes des grandes plages de sable fin de Saint-Jean-de-Monts, 25 minutes du port de Saint-Gilles-Croix-de-Vie, 30 minutes du Passage du Gois et de l’île de Noirmoutier, 45 minutes de Nantes et 1 heure du Puy du Fou.',
        ],
      },
      {
        bullets: [
          'Commerces à pied au bourg de La Garnache : boulangerie, supermarché, pharmacie, tabac et notre restaurant partenaire Le Petit Saint Thomas à deux pas.',
          'Retour de plage tout confort : 7 salles de bain sur l’ensemble du Clos, buanderies équipées, plancha professionnelle, brasero, sauna finlandais 4 places et bain nordique au feu de bois.',
          'Rayonnement sans contrainte : deux parkings publics gratuits à proximité immédiate et accès rapide vers le littoral, l’embarcadère de Fromentine (île d’Yeu), Nantes et le bocage.',
        ],
        heading:
          'Tous les plaisirs de la Vendée atlantique avec le confort d’une maison d’architecte',
        paragraphs: [
          'En été comme hors saison, votre séjour mêle grand air marin et art de vivre : matinée sur les marais salants de Noirmoutier ou dans les bourrines du Marais Breton, après-midi baignade ou vélo sur les pistes cyclables littorales, puis apéritif d’huîtres de Vendée et barbecue bio livrés dans votre patio clos au retour.',
        ],
      },
      {
        heading:
          'Trois configurations 4 étoiles adaptées à la taille de votre famille ou de votre groupe',
        paragraphs: [
          'Pour un séjour jusqu’à 7 personnes, L’Atelier d’Artistes déploie sa grande verrière sur le patio et son bain nordique au feu de bois (2 chambres, 2 salles de bain). Jusqu’à 12 personnes, La Villa Arty réunit 4 chambres doubles en suite, un salon convivial, une salle à manger jusqu’à 30 convives et un sauna finlandais. En privatisant Le Clos complet, vos deux maisons et le patio de 150 m² vous appartiennent entièrement pour 19 couchages.',
        ],
      },
    ],
    sisterCallout: {
      body: 'À quelques pas du Clos, prolongez vos journées sur la côte à la table Bib Gourmand Michelin du Petit Saint Thomas (poissons des criées vendéennes, Saint-Jacques, huîtres de L’Époids) ou faites-vous livrer petits déjeuners, cocottes et plateaux plancha bio dans votre patio.',
      ctaLabel: 'Découvrir Le Petit Saint Thomas',
      heading: 'Gastronomie vendéenne à pied depuis votre gîte',
      href: 'https://lepetitsaintthomas.com/',
    },
    table: {
      caption:
        'Distances depuis Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache)',
      headers: ['Destination', 'Temps de route', 'Expériences incontournables'],
      rows: [
        ['Challans', '6 min', 'Marché vendéen, commerces, producteurs locaux'],
        [
          'Saint-Jean-de-Monts',
          '20 min',
          '8 km de plages de sable fin, forêt domaniale, golf, char à voile',
        ],
        [
          'Saint-Gilles-Croix-de-Vie',
          '25 min',
          'Port de pêche, sardinerie, corniche vendéenne, marchés côtiers',
        ],
        [
          'Passage du Gois & Île de Noirmoutier',
          '30 min',
          'Route submersible à marée basse, marais salants, bois de la Chaize',
        ],
        [
          'Embarcadère de Fromentine (Île d’Yeu)',
          '30 min',
          'Traversée en bateau vers l’île d’Yeu pour la journée',
        ],
        [
          'Nantes & Aéroport Nantes Atlantique',
          '45 min',
          'Machines de l’île, Château des Ducs, accès aérien & TGV',
        ],
        [
          'Puy du Fou & Les Sables-d’Olonne',
          '1 h',
          'Spectacles grandioses du Puy du Fou · Baie du Vendée Globe',
        ],
      ],
    },
  },
  'gite-sauna-bain-nordique-vendee': {
    breadcrumbName: 'Gîte sauna & bain nordique Vendée',
    directAnswer:
      'Le Clos du Petit Saint Thomas à La Garnache (Vendée, 20 min des plages) réunit deux équipements bien-être authentiques dans ses gîtes de charme 4 étoiles : un sauna finlandais 4 places dans l’ancienne pièce du four à pain de La Villa Arty (12 pers.) et un bain nordique extérieur 4 à 6 places chauffé au feu de bois sous l’arbre à sureau du patio clos de 150 m² (L’Atelier d’Artistes 7 pers. ou privatisation complète 19 pers.), complétés par des massages bio (65 €/h) et cours de Pilates sur place.',
    directAnswerLabel: 'Bien-être 4★ · Sauna finlandais & bain nordique',
    eyebrow: 'Sauna finlandais · Bain nordique au feu de bois · Patio 150 m²',
    faqHeading:
      'Questions fréquentes — Gîte avec sauna et bain nordique en Vendée',
    faqs: [
      {
        a: 'La Villa Arty (jusqu’à 12 personnes) dispose de son sauna finlandais 4 places avec salle de douche privative. L’Atelier d’Artistes (jusqu’à 7 personnes) bénéficie du bain nordique extérieur 4 à 6 places chauffé au feu de bois. En réservant Le Clos complet (jusqu’à 19 personnes), vous profitez en exclusivité des deux équipements et de tout le patio clos de 150 m² sans vis-à-vis.',
        q: 'Quel gîte dispose du sauna et lequel dispose du bain nordique ?',
      },
      {
        a: 'Oui, c’est un véritable bain nordique traditionnel 4 à 6 places chauffé au feu de bois, installé sous l’arbre à sureau dans le patio arboré — un rituel chaleureux apprécié aussi bien en hiver et à l’automne que lors des soirées d’été.',
        q: 'Le bain nordique est-il chauffé au feu de bois toute l’année ?',
      },
      {
        a: 'Oui. Laurence réalise sur place des massages énergétiques corps entier d’une heure aux huiles biologiques (65 €, sur réservation 24h à l’avance au 06 75 74 72 20) et Layla anime des séances de Pilates, cross training ou renforcement musculaire (40 € en solo / 55 € en groupe).',
        q: 'Peut-on réserver des massages ou des séances de Pilates directement au gîte ?',
      },
      {
        a: 'Absolument. Le sauna intérieur et le bain nordique au feu de bois font du Clos une destination bien-être recherchée d’octobre à avril, que l’on associe idéalement à un dîner gastronomique au Petit Saint Thomas ou à une cocotte maison livrée sur place.',
        q: 'Le gîte est-il adapté à un week-end cocooning hors saison en Vendée ?',
      },
    ],
    gallery: [
      {
        alt: 'Sauna finlandais 4 places de La Villa Arty au Clos du Petit Saint Thomas',
        caption:
          'Sauna finlandais 4 places dans l’ancienne pièce du four à pain',
        src: '/photos/service/sauna.jpg',
      },
      {
        alt: 'Massage énergétique aux huiles bio à domicile au Clos du Petit Saint Thomas',
        caption:
          'Massage énergétique corps entier 1h aux huiles bio par Laurence (65 €)',
        src: '/photos/service/massage.jpg',
      },
      {
        alt: 'Cours de sport et Pilates à domicile au Clos du Petit Saint Thomas',
        caption:
          'Séances privées de Pilates & renforcement par Layla (40 € solo / 55 € groupe)',
        src: '/photos/service/cours-de-sport-layla-v4.webp',
      },
    ],
    heroAlt:
      'Sauna finlandais et bien-être au Clos du Petit Saint Thomas en Vendée',
    heroImage: '/photos/privatisation/sauna.jpg',
    heroLine1: 'Sauna &',
    heroLine2: 'bain nordique',
    heroTagline:
      'Sauna finlandais, bain nordique au feu de bois, patio clos de 150 m² et soins bien-être à domicile en Vendée.',
    metaDescription:
      'Gîte de charme 4★ en Vendée avec sauna finlandais et bain nordique chauffé au feu de bois : Le Clos du Petit Saint Thomas à La Garnache (7, 12 ou 19 pers.), patio clos 150 m².',
    metaTitle:
      'Gîte avec sauna et bain nordique privatif en Vendée — Le Clos du Petit Saint Thomas',
    path: '/gite-sauna-bain-nordique-vendee',
    relatedLinks: [
      {
        description:
          'Consultez les cartes de massages (65 €), Pilates (40 €–55 €), petits déjeuners et repas maison.',
        href: '/services',
        title: 'Tous nos services bien-être & repas',
      },
      {
        description:
          'Découvrez la privatisation complète des deux bâtisses (19 couchages, sauna + bain nordique).',
        href: '/hebergements/le-clos-du-petit-saint-thomas',
        title: 'Privatiser Le Clos complet (19 pers.)',
      },
      {
        description:
          'Vérifiez les disponibilités en direct pour votre week-end cocooning.',
        href: '/book',
        title: 'Réserver votre séjour bien-être',
      },
    ],
    sections: [
      {
        heading:
          'Un vrai rituel nordique dans deux bâtisses du XVIIᵉ siècle en Vendée',
        paragraphs: [
          'Loin des spas gonflables sans charme, Le Clos du Petit Saint Thomas a pensé le bien-être comme un art de vivre architectural. Au cœur du bourg historique de La Garnache (à 20 minutes de l’océan et 45 minutes de Nantes), nos deux maisons de ville du XVIIᵉ siècle rénovées par des architectes associent matériaux nobles, intimité d’un patio clos de 150 m² sans vis-à-vis et vrais équipements nordiques.',
          'Dans La Villa Arty, le sauna finlandais quatre places a trouvé place dans l’ancienne pièce du four à pain en pierre, accompagné de sa propre salle de douche et WC. Dans le patio arboré, sous l’arbre à sureau, le bain nordique extérieur quatre à six places chauffe doucement au feu de bois — un bonheur absolu à la tombée du jour, entre vapeur chaude et air marin.',
        ],
      },
      {
        bullets: [
          'Sauna finlandais 4 places (La Villa Arty & Clos complet) : chaleur sèche traditionnelle, douche dédiée, accès direct vers le patio pour alterner chaud et frais.',
          'Bain nordique au feu de bois 4 à 6 places (L’Atelier d’Artistes & Clos complet) : bain scandinave authentique en bois sous le sureau du patio clos.',
          'Massage énergétique à domicile (Laurence — 65 € / 1h) : soin corps entier sur table aux huiles biologiques, mouvements enveloppants et acupression.',
          'Pilates, renforcement musculaire & cross training (Layla — 40 € solo / 55 € groupe) : séance sur mesure dans le patio ou en intérieur.',
          'Dégustation de vins privée (Sarah — dès 30 €/pers.) : 8 thèmes œnologiques de 2 à 18 personnes.',
        ],
        heading:
          'Prolongez la détente avec nos partenaires bien-être à domicile',
        paragraphs: [
          'Pour un week-end entre amis, un enterrement de vie de jeune fille raffiné, une retraite bien-être ou des vacances familiales hors saison, composez un programme sur mesure sans même reprendre la voiture : nos praticiens locaux se déplacent directement au Clos du Petit Saint Thomas sur réservation 24 heures à l’avance.',
        ],
      },
      {
        heading:
          'Bien-être + gastronomie maison : l’expérience complète du Clos',
        paragraphs: [
          'Rien ne prolonge mieux une séance de sauna et de bain nordique qu’un petit déjeuner maison livré à 9h (12 € ou 19 €), un plateau d’huîtres de Vendée ouvertes (36 €), une cocotte mijotée par Le Petit Saint Thomas (20 € à 75 €) ou un dîner gastronomique à pied dans notre restaurant partenaire Bib Gourmand Michelin.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Associez votre parenthèse sauna & bain nordique à un dîner gastronomique au Petit Saint Thomas (à quelques pas) ou commandez nos petits déjeuners (12 €/19 €) et cocottes maison livrés directement au Clos.',
      ctaLabel: 'Voir la table Le Petit Saint Thomas',
      heading: 'Ajoutez la gastronomie Bib Gourmand à votre séjour détente',
      href: 'https://lepetitsaintthomas.com/menu',
    },
    table: {
      caption:
        'Équipements bien-être et prestations à domicile au Clos du Petit Saint Thomas',
      headers: ['Expérience', 'Accès / Tarif', 'Détails pratiques'],
      rows: [
        [
          'Sauna finlandais (4 places)',
          'Inclus dans La Villa Arty & Le Clos complet',
          'Installé dans l’ancien four à pain avec salle de douche et WC',
        ],
        [
          'Bain nordique au feu de bois (4–6 places)',
          'Inclus dans L’Atelier d’Artistes & Le Clos complet',
          'Extérieur sous l’arbre à sureau dans le patio clos de 150 m²',
        ],
        [
          'Massage énergétique bio (1h)',
          '65 € / personne',
          'Réalisé sur place par Laurence (06 75 74 72 20, résa 24h avant)',
        ],
        [
          'Coaching sport / Pilates (1h)',
          '40 € solo · 55 € groupe',
          'Animé sur place par Layla (06 48 28 57 82, résa 24h avant)',
        ],
        [
          'Dégustation de vins privée',
          'À partir de 30 € / pers.',
          'De 2 à 18 pers. avec Sarah (07 87 07 95 09, 8 thèmes)',
        ],
      ],
    },
  },
  'grand-gite-groupe-vendee': {
    breadcrumbName: 'Grand gîte de groupe Vendée (19 pers.)',
    directAnswer:
      'Le Clos du Petit Saint Thomas (16 Grand Rue, 85710 La Garnache, Vendée) est un grand gîte de charme classé Meublé de Tourisme 4 étoiles offrant exactement 7, 12 ou 19 couchages répartis dans deux maisons de ville du XVIIᵉ siècle rénovées (> 400 m²) : 6 chambres, 7 salles de bain, une salle à manger accueillant jusqu’à 30 convives, un patio clos et arboré de 150 m² sans vis-à-vis, un sauna finlandais 4 places et un bain nordique au feu de bois.',
    directAnswerLabel: 'Capacités exactes · 7, 12 ou 19 personnes',
    eyebrow: 'Grand gîte 4★ · 7, 12 ou 19 couchages · 6 chambres · 7 SdB',
    faqHeading:
      'Questions fréquentes — Grand gîte de groupe 15 à 20 personnes en Vendée',
    faqs: [
      {
        a: 'La capacité maximale exacte du Clos complet est de 19 couchages (ni 18, ni 20–25) : 12 couchages dans La Villa Arty (4 chambres doubles + 2 canapés doubles convertibles + 1 lit bébé) et 7 couchages dans L’Atelier d’Artistes (1 chambre double avec lit bébé + 1 chambre triple + 1 canapé double convertible). La grande salle à manger de La Villa Arty peut réunir jusqu’à 30 convives à table.',
        q: 'Combien de personnes exactement peuvent dormir et manger au Clos du Petit Saint Thomas ?',
      },
      {
        a: 'Le Clos n’est pas un domaine isolé dans un parc de plusieurs hectares : ce sont deux bâtisses historiques de ville du XVIIᵉ siècle (> 400 m²) reliées par un patio clos, pavé et arboré de 150 m² entièrement sans vis-à-vis, au cœur du bourg de La Garnache avec tous les commerces accessibles à pied et deux parkings publics gratuits tout proches.',
        q: 'Quel est le cadre exact du gîte (bourg, jardin, voisinage) ?',
      },
      {
        a: 'Le Clos compte 7 salles de bain au total (5 dans La Villa Arty — dont une par chambre double + celle du sauna — et 2 salles de douche dans L’Atelier d’Artistes), deux cuisines professionnelles entièrement équipées, deux salons et deux entrées indépendantes.',
        q: 'Combien y a-t-il de chambres et de salles de bain pour un groupe ?',
      },
      {
        a: 'Oui. Notre restaurant partenaire Bib Gourmand Michelin Le Petit Saint Thomas (à quelques pas) livre directement au Clos petits déjeuners maison (12 €/19 €), apéritifs, huîtres de Vendée (36 €), cocottes pour 6 personnes (20 €–75 €), plateaux plancha bio (120 €) et vins de cave.',
        q: 'Peut-on commander des repas traiteur ou petits déjeuners livrés au grand gîte ?',
      },
      {
        a: 'La caution s’élève à 2 000 € par bâtisse (La Villa Arty ou L’Atelier d’Artistes) et 4 000 € pour la privatisation complète du Clos (chèques non encaissés). Arrivée à partir de 15h, départ avant 10h, taxe de séjour et charges usuelles incluses.',
        q: 'Quel est le montant de la caution et quelles sont les modalités de séjour ?',
      },
    ],
    gallery: [
      {
        alt: 'Le patio clos de 150 m² reliant La Villa Arty et L’Atelier d’Artistes',
        caption:
          'Patio clos et arboré de 150 m² sans vis-à-vis : plancha, brasero & grande table',
        src: '/photos/housing/patio.jpg',
      },
      {
        alt: 'Salon et espace de vie de La Villa Arty pour groupes jusqu’à 19 personnes',
        caption: 'Plus de 400 m² rénovés par deux architectes locaux',
        src: '/photos/gallery/optimized/salon-clos.webp',
      },
      {
        alt: 'Grande cuisine équipée du Clos du Petit Saint Thomas en Vendée',
        caption:
          'Deux cuisines entièrement équipées pour cuisiner en grand groupe',
        src: '/photos/service/kitchen-pro.jpg',
      },
    ],
    heroAlt:
      'Grand gîte de groupe 4 étoiles Le Clos du Petit Saint Thomas en Vendée (19 personnes)',
    heroImage: '/photos/housing/clos-main.jpg',
    heroLine1: 'Grand gîte',
    heroLine2: 'de groupe',
    heroTagline:
      'Jusqu’à 19 couchages, 6 chambres, 7 salles de bain, patio clos de 150 m², sauna et bain nordique en Vendée.',
    metaDescription:
      'Grand gîte de groupe 4★ en Vendée (15 à 19 personnes) à La Garnache : 6 chambres, 7 salles de bain, salle à manger 30 pers., patio clos 150 m², sauna finlandais & bain nordique.',
    metaTitle:
      'Grand gîte de groupe en Vendée (7, 12 ou 19 personnes) — Le Clos du Petit Saint Thomas',
    path: '/grand-gite-groupe-vendee',
    relatedLinks: [
      {
        description:
          'Plan des pièces, photos et conditions de la privatisation complète.',
        href: '/hebergements/le-clos-du-petit-saint-thomas',
        title: 'Fiche complète Le Clos (19 couchages)',
      },
      {
        description:
          'Petits déjeuners maison, cocottes 6 pers., plancha bio, vins et bien-être livrés sur place.',
        href: '/services',
        title: 'Services traiteur & bien-être',
      },
      {
        description:
          'Consultez le calendrier OpenPro en direct et réservez sans commission.',
        href: '/book',
        title: 'Disponibilités & réservation directe',
      },
    ],
    sections: [
      {
        heading:
          'Un grand gîte d’architecte 4 étoiles pensé pour vivre ensemble… sans jamais se marcher dessus',
        paragraphs: [
          'Réunir 15 à 19 personnes en Vendée pour une cousinade, un anniversaire marquant, des vacances multi-générationnelles ou un week-end entre amis exige une maison conçue dès l’origine pour les grands groupes. Au 16 Grand Rue à La Garnache (6 min de Challans, 20 min des plages de Saint-Jean-de-Monts, 30 min de Noirmoutier, 45 min de Nantes), Le Clos du Petit Saint Thomas réunit deux bâtisses de ville du XVIIᵉ siècle intégralement repensées par deux architectes locaux sur plus de 400 m².',
          'Contrairement aux grands gîtes rustiques aux dortoirs impersonnels, chaque espace privilégie le confort hôtelier : 6 chambres (dont 4 chambres doubles en suite dans La Villa Arty, nommées en hommage aux artistes vendéens Paul Baudry, Henri Murail, Cécile Sauvage et Florelle), 7 salles de bain au total, deux cuisines entièrement équipées, deux salons, une grande salle à manger pouvant accueillir jusqu’à 30 convives à table, et deux entrées privatives.',
        ],
      },
      {
        bullets: [
          'Patio clos de 150 m² sans vis-à-vis : une cour intérieure pavée et arborée reliant les deux maisons, dotée d’une plancha professionnelle, d’un brasero, de chiliennes et d’une grande table de jardin.',
          'Double espace bien-être : sauna finlandais 4 places dans La Villa Arty + bain nordique extérieur 4 à 6 places chauffé au feu de bois sous le sureau.',
          'Accueil familles & enfants : 2 lits bébé (1 par maison), rehausseurs, chaise haute, jeux, Wi-Fi haut débit et commerces à pied dans le bourg (boulangerie, supermarché, pharmacie).',
          'Zéro corvée de cuisine si vous le souhaitez : livraison directe de petits déjeuners maison (12 € / 19 €), apéritifs, huîtres de Vendée, cocottes pour 6 personnes (20 €–75 €) et plateaux plancha bio (120 €) préparés par notre restaurant Bib Gourmand Michelin Le Petit Saint Thomas.',
        ],
        heading:
          'Patio privatif de 150 m², sauna, bain nordique et restauration Bib Gourmand livrée',
        paragraphs: [
          'Lorsque vous privatisez l’ensemble du Clos, le patio de 150 m² et les deux équipements bien-être sont 100 % réservés à votre groupe. Et si votre effectif est plus restreint, vous pouvez louer séparément La Villa Arty (jusqu’à 12 personnes) ou L’Atelier d’Artistes (jusqu’à 7 personnes).',
        ],
      },
      {
        heading:
          'Transparence totale sur le cadre, la caution et la réservation directe',
        paragraphs: [
          'Le Clos du Petit Saint Thomas est classé Meublé de Tourisme 4 étoiles. Les réservations se font en direct sur notre site via le calendrier OpenPro (sans frais de plateforme), avec un acompte de 30 % à la signature du contrat, le solde 21 jours avant l’arrivée, et une caution non encaissée de 2 000 € par maison (4 000 € pour le Clos complet). Taxe de séjour, eau, gaz et électricité usuels sont inclus ; le linge de lit et de toilette en coton avec lits faits à l’arrivée est disponible en option.',
        ],
      },
    ],
    sisterCallout: {
      body: 'À quelques pas dans le même bourg, réunissez votre groupe autour de la table Bib Gourmand Michelin du Petit Saint Thomas ou faites-vous livrer petits déjeuners, huîtres de Vendée, cocottes et plancha bio directement au Clos.',
      ctaLabel: 'Découvrir Le Petit Saint Thomas',
      heading:
        'Un restaurant Bib Gourmand Michelin à deux pas pour votre groupe',
      href: 'https://lepetitsaintthomas.com/',
    },
    table: {
      caption:
        'Répartition exacte des couchages, salles de bain et équipements du Clos du Petit Saint Thomas',
      headers: [
        'Configuration',
        'Capacité max.',
        'Chambres & SdB',
        'Bien-être & extérieur',
      ],
      rows: [
        [
          "L'Atelier d'Artistes",
          '7 personnes',
          '2 chambres (1 double + lit bébé, 1 triple + 1 canapé double) · 2 SdB',
          'Bain nordique au feu de bois (4–6 pl.) · Verrière sur patio 150 m²',
        ],
        [
          'La Villa Arty',
          '12 personnes',
          '4 chambres doubles + 2 canapés doubles + 1 lit bébé · 5 SdB · Table 30 pers.',
          'Sauna finlandais 4 places · Accès patio 150 m²',
        ],
        [
          'Le Clos complet (privatisation)',
          '19 personnes',
          '6 chambres + 3 canapés doubles + 2 lits bébé · 7 SdB · 2 cuisines',
          'Patio clos 150 m² 100 % privatif + sauna + bain nordique',
        ],
      ],
    },
  },
  'seminaire-privatisation-vendee': {
    breadcrumbName: 'Séminaire & privatisation Vendée',
    directAnswer:
      'Le Clos du Petit Saint Thomas (La Garnache, Vendée — 45 min de Nantes, 6 min de Challans, 20 min des plages) se privatise à la demi-journée, à la journée ou avec hébergement (jusqu’à 19 couchages, 6 chambres, 7 salles de bain, salle à manger jusqu’à 30 convives, Wi-Fi, patio clos de 150 m²) pour vos séminaires d’entreprise, comités de direction, cousinades, mariages en petit comité et shootings photo, avec restauration traiteur Bib Gourmand Michelin sur place par Le Petit Saint Thomas.',
    directAnswerLabel: 'Privatisation clé en main · Avec ou sans couchage',
    eyebrow: 'Séminaires · Cousinades · Petits mariages · Shootings photo',
    faqHeading:
      'Questions fréquentes — Privatisation & séminaire d’entreprise en Vendée',
    faqs: [
      {
        a: 'Oui. Le Clos, La Villa Arty et L’Atelier d’Artistes se louent à la demi-journée, à la journée ou pour une ou plusieurs nuitées, avec ou sans hébergement selon votre format d’événement.',
        q: 'Peut-on privatiser Le Clos à la journée ou à la demi-journée sans dormir sur place ?',
      },
      {
        a: 'Pour un séminaire résidentiel, Le Clos offre jusqu’à 19 couchages dans 6 chambres et 7 salles de bain (6 chambres individuelles ou doubles idéales pour un comité de direction de 6 à 12 cadres, jusqu’à 19 personnes en partageant les chambres). La grande salle à manger de La Villa Arty accueille jusqu’à 30 personnes assises.',
        q: 'Quelle est la capacité pour un séminaire d’entreprise ou un comité de direction ?',
      },
      {
        a: 'Oui, c’est notre force unique en Vendée : notre restaurant partenaire Le Petit Saint Thomas (Bib Gourmand Michelin & Maître Restaurateur, à quelques pas) assure petits déjeuners maison, pauses, cocktails déjeunatoires, plateaux plancha bio, cocottes ou dîners gastronomiques servis au Clos ou au restaurant.',
        q: 'Assurez-vous la restauration traiteur pour les séminaires et petits mariages ?',
      },
      {
        a: 'Oui : dégustation de vins commentée par Sarah (2 à 18 personnes, dès 30 €/pers.), séance de sport ou Pilates en équipe avec Layla (55 €/groupe), massages bien-être par Laurence (65 €/h), accès au sauna finlandais et au bain nordique, ou excursions côte/Noirmoutier à 20–30 minutes.',
        q: 'Quelles activités de team building proposez-vous sur place ?',
      },
    ],
    gallery: [
      {
        alt: 'Espace de réunion lumineux pour séminaire d’entreprise au Clos du Petit Saint Thomas',
        caption:
          'Travailler autrement dans une bâtisse d’architecte du XVIIᵉ siècle',
        src: '/photos/privatisation/meeting.jpg',
      },
      {
        alt: 'Grande table dressée pour réception ou dîner de séminaire en Vendée',
        caption:
          'Salle à manger conviviale pouvant accueillir jusqu’à 30 convives',
        src: '/photos/privatisation/table.jpg',
      },
      {
        alt: 'Amuse-bouches traiteur préparés par Le Petit Saint Thomas pour un événement au Clos',
        caption: 'Restauration 100 % fait-maison par Le Petit Saint Thomas',
        src: '/photos/privatisation/appetizer.jpg',
      },
    ],
    heroAlt:
      'Privatisation et séminaire d’entreprise au Clos du Petit Saint Thomas en Vendée',
    heroImage: '/photos/privatisation/shooting-photo.webp',
    heroLine1: 'Séminaire &',
    heroLine2: 'privatisation',
    heroTagline:
      'Comités de direction, séminaires résidentiels, cousinades, petits mariages et shootings photo à 45 min de Nantes.',
    metaDescription:
      'Privatisez un lieu de charme 4★ en Vendée (La Garnache, 45 min Nantes) pour séminaire d’entreprise, cousinade, petit mariage ou shooting : jusqu’à 19 couchages, table 30 pers., traiteur Bib Gourmand.',
    metaTitle:
      'Séminaire d’entreprise & privatisation de charme en Vendée — Le Clos du Petit Saint Thomas',
    path: '/seminaire-privatisation-vendee',
    relatedLinks: [
      {
        description:
          'Découvrez nos prestations traiteur, vins, dégustations et bien-être sur place.',
        href: '/services',
        title: 'Carte des services & traiteur au Clos',
      },
      {
        description:
          'Décrivez votre projet (date, format, nombre de participants) pour un devis personnalisé.',
        href: '/contact',
        title: 'Demander un devis de privatisation',
      },
      {
        description:
          'Tous les détails des 6 chambres, 7 salles de bain et 19 couchages.',
        href: '/grand-gite-groupe-vendee',
        title: 'Capacités & espaces du Clos',
      },
    ],
    sections: [
      {
        heading:
          'Un lieu de charme confidentiel « comme à la maison » pour vos séminaires à 45 min de Nantes',
        paragraphs: [
          'Loin des salles de réunion standardisées d’hôtels de périphérie, Le Clos du Petit Saint Thomas offre aux équipes dirigeantes et PME un cadre inspirant, lumineux et 100 % privatif. Situé à La Garnache — à 45 minutes de Nantes et de l’aéroport Nantes Atlantique, 6 minutes de Challans et 20 minutes de l’océan — l’ensemble réunit plus de 400 m² dans deux bâtisses du XVIIᵉ siècle à la décoration artistique contemporaine autour d’un patio clos de 150 m².',
          'Travaillez en plénière dans la grande salle à manger de La Villa Arty (jusqu’à 30 personnes assises), répartissez vos ateliers en sous-groupes entre le salon de la Villa et la grande verrière de L’Atelier d’Artistes, puis profitez du patio sans vis-à-vis pour vos pauses café et déjeuners au grand air.',
        ],
      },
      {
        bullets: [
          'Séminaires & comités de direction (COMEX / CODIR) : location à la demi-journée, à la journée ou en résidentiel (6 chambres individuelles ou jusqu’à 19 couchages, 7 salles de bain, Wi-Fi, TV connectées).',
          'Cousinades & réunions de famille : deux maisons autonomes qui se rejoignent sur le patio clos de 150 m², deux cuisines équipées, brasero, plancha, sauna finlandais et bain nordique.',
          'Mariages en petit comité & anniversaires : privatisation complète avec restauration sur mesure par notre brigade traiteur Le Petit Saint Thomas, location de vaisselle et de mobilier possible.',
          'Shootings photo & tournages : architecture XVIIᵉ siècle, tomettes d’époque, grande verrière d’atelier d’artiste et décoration « Arty » à la lumière naturelle remarquable.',
        ],
        heading:
          'Quatre usages, une logistique fluide avec traiteur Bib Gourmand intégré',
        paragraphs: [
          'Parce que Le Clos est géré par David et Magali Bourmaud (propriétaires du restaurant Bib Gourmand Michelin et service traiteur Le Petit Saint Thomas à deux pas), vous disposez d’un interlocuteur unique pour le lieu, l’hébergement, la restauration sur mesure (du petit déjeuner maison au dîner gastronomique) et les animations sur place (dégustation de vins, coaching bien-être, massages).',
        ],
      },
      {
        heading:
          'Comment organiser votre privatisation ou votre devis séminaire ?',
        paragraphs: [
          'Contactez-nous directement par téléphone au 02 51 49 05 99, par e-mail à contact@leclosdupetitsaintthomas.com ou via notre page Contact en précisant vos dates souhaitées, le nombre de participants (avec ou sans couchage) et vos envies de restauration ou d’ateliers. Nous vous répondons rapidement avec une proposition sur mesure.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Besoin d’un dîner de gala, d’un cocktail déjeunatoire ou d’un repas de mariage en petit comité ? Notre brigade traiteur Le Petit Saint Thomas cuisine 100 % maison sur place ou vous accueille à sa table gastronomique à quelques pas.',
      ctaLabel: 'Voir notre service traiteur',
      heading: 'Traiteur gastronomique & table Bib Gourmand intégrés',
      href: 'https://lepetitsaintthomas.com/traiteur-mariage-vendee',
    },
    table: {
      caption:
        'Formats de privatisation au Clos du Petit Saint Thomas (La Garnache, Vendée)',
      headers: ['Format', 'Capacité', 'Options sur place'],
      rows: [
        [
          'Journée / demi-journée d’étude',
          'Jusqu’à 30 pers. (salle à manger + verrière)',
          'Petits déjeuners (12 €/19 €), pauses, cocktails, repas traiteur, Wi-Fi',
        ],
        [
          'Séminaire résidentiel / CODIR',
          '6 chambres individuelles à 19 couchages (7 SdB)',
          'Dîner au Petit Saint Thomas ou chef/cocottes au Clos, dégustation vins',
        ],
        [
          'Cousinade / petit mariage / fête',
          'Jusqu’à 19 couchages · 30 convives à table',
          'Patio 150 m² privatisé, sauna, bain nordique, gâteaux & traiteur sur mesure',
        ],
        [
          'Shooting photo / tournage',
          'Privatisation à la demi-journée ou journée',
          'Verrière d’atelier, bâtisses XVIIᵉ, décoration Arty, patio paysager',
        ],
      ],
    },
  },
  'sejour-gastronomique-vendee': {
    breadcrumbName: 'Séjour gastronomique en Vendée',
    directAnswer:
      'Au 16 Grand Rue à La Garnache (Vendée, à 6 min de Challans et 30 min de Noirmoutier), Le Clos du Petit Saint Thomas réunit deux maisons de bourg du XVIIᵉ siècle classées 4 étoiles (7, 12 ou 19 couchages, patio clos de 150 m², sauna finlandais et bain nordique au feu de bois) à quelques pas de notre restaurant partenaire Le Petit Saint Thomas (Bib Gourmand Michelin & Maître Restaurateur), avec dîner à pied et repas du chef livrés sur place.',
    directAnswerLabel: 'L’essentiel · Gîte 4★ avec chef & table Michelin',
    eyebrow: 'Gîtes 4★ + Table Bib Gourmand à pied · La Garnache, Vendée',
    faqHeading:
      'Questions fréquentes — Séjour gastronomique & gîte avec chef en Vendée',
    faqs: [
      {
        a: 'Oui : Le Clos du Petit Saint Thomas (16 Grand Rue) et Le Petit Saint Thomas (25 rue de Lattre de Tassigny) sont tous deux situés dans le bourg historique de La Garnache, à quelques pas l’un de l’autre, et appartiennent à la même famille — David et Magali Bourmaud.',
        q: 'Le restaurant Le Petit Saint Thomas est-il vraiment accessible à pied depuis Le Clos ?',
      },
      {
        a: 'Dès 12 € par personne pour un petit déjeuner maison (19 € pour Le Brunché), 36 € pour ~30 huîtres vendéennes ouvertes, 50 € pour une planche charcuterie/fromages, 20 € à 75 € pour nos cocottes mijotées (~6 pers.), 120 € pour la plancha bio (6–8 pers.) et 8 €/part pour nos desserts maison. Il suffit de commander avant 12h la veille au 02 51 49 05 99.',
        q: 'Quels repas de chef peut-on faire livrer directement dans le gîte ?',
      },
      {
        a: 'Vous choisissez selon la taille de votre groupe : L’Atelier d’Artistes jusqu’à 7 personnes (2 chambres, 2 salles de bain, bain nordique au feu de bois), La Villa Arty jusqu’à 12 personnes (4 chambres, 5 salles de bain, sauna finlandais 4 places, salle à manger 30 couverts) ou le Clos entier jusqu’à 19 personnes (6 chambres, 7 salles de bain, patio clos de 150 m²).',
        q: 'Combien de personnes peuvent séjourner au Clos pour un week-end gastronomique ?',
      },
      {
        a: 'Oui. C’est toute la force de notre duo par rapport à un hôtel ou un château gastronomique : votre groupe dispose d’une grande maison privative avec patio clos, sauna, bain nordique et salle à manger de 30 places, tout en bénéficiant d’une table Bib Gourmand Michelin à pied et de repas livrés sur place.',
        q: 'Peut-on organiser une cousinade, un anniversaire ou un séminaire gastronomique au Clos ?',
      },
      {
        a: 'Le restaurant Le Petit Saint Thomas est ouvert du mercredi au samedi midi (12h15–13h45) et soir (19h30–21h00), ainsi que le dimanche midi (12h15–13h45) ; il est fermé lundi et mardi. Les repas livrés au Clos et les prestations traiteur s’organisent sur commande préalable.',
        q: 'Quels jours peut-on dîner au restaurant pendant un séjour au Clos ?',
      },
      {
        a: 'Vous profitez de la côte vendéenne et des grands sites sans embouteillages : Challans (6 min), Saint-Jean-de-Monts (20 min), Saint-Gilles-Croix-de-Vie (25 min), île de Noirmoutier & Passage du Gois (30 min), Nantes & aéroport (45 min), Puy du Fou (1 h).',
        q: 'Que visiter autour du Clos durant un week-end gastronomique en Vendée ?',
      },
    ],
    gallery: [
      {
        alt: 'Patio clos de 150 m² du Clos du Petit Saint Thomas à La Garnache, Vendée',
        caption: 'Patio clos de 150 m² sans vis-à-vis au cœur du bourg',
        src: '/photos/housing/patio.jpg',
      },
      {
        alt: 'Paniers petits déjeuners et apéritifs préparés par Le Petit Saint Thomas et livrés au Clos',
        caption:
          'Petits déjeuners (12 €/19 €), huîtres, cocottes & plancha livrés',
        src: '/photos/service/aperitifs-brunch.webp',
      },
      {
        alt: 'Sauna finlandais 4 places dans l’ancien four à pain de La Villa Arty',
        caption:
          'Sauna finlandais & bain nordique au feu de bois entre les repas',
        src: '/photos/service/sauna.jpg',
      },
    ],
    heroAlt:
      'Le Clos du Petit Saint Thomas, gîtes 4 étoiles avec table gastronomique Michelin et chef sur place à La Garnache en Vendée',
    heroImage: '/photos/housing/clos-main.jpg',
    heroLine1: 'Séjour',
    heroLine2: 'gastronomique',
    heroTagline:
      'Gîtes 4★ pour 7, 12 ou 19 personnes, sauna & bain nordique, à pied de notre table Bib Gourmand Michelin en Vendée.',
    metaDescription:
      'Gîte avec chef et table Michelin en Vendée : séjournez au Clos 4★ (7 à 19 pers., sauna, bain nordique, patio 150 m²) à pied du Petit Saint Thomas à La Garnache.',
    metaTitle:
      'Séjour gastronomique en Vendée : gîte 4★ avec chef & table Michelin — Le Clos',
    path: '/sejour-gastronomique-vendee',
    relatedLinks: [
      {
        description:
          'Consultez les 6 menus livrés au Clos : petits déjeuners, huîtres, cocottes, plancha, vins et bien-être.',
        href: '/services',
        title: 'Services & repas livrés au Clos',
      },
      {
        description:
          'Capacités exactes 7, 12 ou 19 couchages, 6 chambres, 7 salles de bain et salle à manger 30 places.',
        href: '/grand-gite-groupe-vendee',
        title: 'Grand gîte groupe Vendée (19 pers.)',
      },
      {
        description:
          'Sauna finlandais 4 places, bain nordique au feu de bois et patio clos de 150 m².',
        href: '/gite-sauna-bain-nordique-vendee',
        title: 'Gîte sauna & bain nordique',
      },
      {
        description:
          'Vérifiez les disponibilités en direct pour Le Clos, La Villa Arty ou L’Atelier d’Artistes.',
        href: '/book',
        title: 'Réserver votre séjour',
      },
    ],
    sections: [
      {
        heading:
          'Un gîte de charme 4 étoiles pensé par des restaurateurs Michelin',
        paragraphs: [
          'En Vendée, organiser un week-end gastronomique en famille, entre amis ou entre collègues oblige souvent à arbitrer entre la convivialité d’une grande maison privée et le plaisir d’une vraie table gastronomique. Au 16 Grand Rue à La Garnache, David et Magali Bourmaud — restaurateurs depuis 2001 à la tête du Petit Saint Thomas (Bib Gourmand Michelin et Maître Restaurateur) — ont conçu Le Clos du Petit Saint Thomas pour réunir les deux mondes sans compromis.',
          'Installé dans deux bâtisses de bourg du XVIIᵉ siècle rénovées par des architectes (plus de 400 m² habitables, classées Meublé de Tourisme 4 étoiles), Le Clos offre une alternative intimiste et chaleureuse aux grands hôtels ou châteaux gastronomiques de Vendée. Ici, vous privatisez une maison complète — L’Atelier d’Artistes (jusqu’à 7 personnes), La Villa Arty (jusqu’à 12 personnes) ou l’ensemble du Clos (jusqu’à 19 personnes, 6 chambres, 7 salles de bain) — articulée autour d’un patio clos paysager de 150 m² sans vis-à-vis, à quelques pas seulement du restaurant.',
        ],
      },
      {
        bullets: [
          'Paniers petits déjeuners maison : Le Classique (12 €/pers.) ou Le Brunché (19 €/pers.), déposés à 8h, 9h ou 10h.',
          'Apéritifs & terroir vendéen : ~30 huîtres de Vendée ouvertes avec beurre aux algues (36 €), planche charcuterie & fromages locaux (50 €), tartinades et pain suédois au cumin (20 €).',
          'Cocottes mijotées (~6 pers.) & plancha bio : rata de seiche, sauté de veau ou canard confit teriyaki (75 €), curry légumes coco (36 €), mogettes de Vendée (20 €), plateau plancha/barbecue bio pour 6–8 convives (120 €).',
          'Desserts maison & cave de 150 références : parfait chocolat Jivara ou entremet framboise-estragon (8 €/part), vins sélectionnés (10 € à 43 € la bouteille), cocktails en bocaux (4,50 €).',
        ],
        heading:
          'Gîte avec chef et traiteur sur place : la liberté d’une maison, la cuisine du Petit Saint Thomas',
        paragraphs: [
          'Séjourner au Clos, c’est ne plus avoir à choisir entre faire les courses pour dix-neuf personnes ou dîner au restaurant à chaque repas. Nos deux cuisines professionnelles équipées vous laissent libre de cuisiner quand vous en avez envie — et, dès que vous souhaitez lâcher prise, la brigade du Petit Saint Thomas prend le relais en livrant directement au Clos vos petits déjeuners, vos huîtres ouvertes, vos cocottes mijotées ou une réception traiteur sur mesure dans la salle à manger de 30 couverts.',
          'Le soir de votre choix (du mercredi au samedi, ou le dimanche midi), il vous suffit de traverser le bourg à pied pour vous attabler au Petit Saint Thomas (25 rue de Lattre de Tassigny) autour des menus de saison de 25 € à 63 € — sans jamais désigner de conducteur pour le retour.',
        ],
      },
      {
        heading:
          'Sauna finlandais, bain nordique au feu de bois et ateliers bien-être sur place',
        paragraphs: [
          'Entre un déjeuner iodé à Noirmoutier et un dîner gastronomique au Petit Saint Thomas, le Clos cultive l’art de ralentir. La Villa Arty cache un sauna finlandais 4 places dans son ancien four à pain, tandis que L’Atelier d’Artistes s’ouvre sur le bain nordique chauffé au feu de bois (4 à 6 places) blotti sous le sureau du patio clos de 150 m². En privatisant le Clos complet, les deux équipements bien-être sont à votre entière disposition.',
          'Pour parfaire votre week-end gourmand, nos partenaires locaux interviennent directement dans le gîte : dégustation de vins privée animée par Sarah (2 à 18 personnes, dès 30 €/pers.), massage énergétique d’une heure aux huiles bio avec Laurence (65 €) ou séance de Pilates / coaching bien-être avec Layla (40 € solo / 55 € en groupe).',
        ],
      },
      {
        heading:
          'Un camp de base central entre Noirmoutier, plages vendéennes, Nantes et Puy du Fou',
        paragraphs: [
          'Parce que Le Clos est une adresse de centre-bourg vivante — et non un domaine isolé en pleine campagne — boulangerie, commerces et restaurant sont accessibles à pied, tandis que toute la Vendée s’ouvre à moins d’une heure : Challans à 6 min, Sallertaine à 10 min, les plages de Saint-Jean-de-Monts à 20 min, Saint-Gilles-Croix-de-Vie à 25 min, le Passage du Gois et l’île de Noirmoutier à 30 min, Nantes et son aéroport à 45 min, et le Puy du Fou à 1 h.',
          'Pour réserver votre séjour gastronomique, consultez nos disponibilités en direct sur la page Réserver (OpenPro) et pensez à réserver en parallèle votre table au Petit Saint Thomas (02 51 49 05 99). Pour une privatisation de groupe, un séminaire résidentiel ou un programme sur mesure avec repas livrés, écrivez-nous directement : nous orchestrons l’ensemble en un seul échange.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Découvrez les menus de saison (25 € à 63 €), les coffrets cadeaux (107 €, 147 €, 167 €) et réservez votre table au restaurant Bib Gourmand Michelin Le Petit Saint Thomas, à quelques pas du Clos.',
      ctaLabel: 'Voir le séjour côté Restaurant',
      heading: 'Découvrir la table Bib Gourmand Le Petit Saint Thomas',
      href: 'https://lepetitsaintthomas.com/sejour-gastronomique-vendee',
    },
    table: {
      caption:
        'Composez votre séjour gastronomique au Clos du Petit Saint Thomas (Vendée)',
      headers: ['Volet du séjour', 'Options disponibles', 'Tarifs & repères'],
      rows: [
        [
          'Hébergement 4★ privatisé',
          'L’Atelier d’Artistes (7 pers.), La Villa Arty (12 pers.) ou Le Clos entier (19 pers.)',
          '6 ch., 7 SdB, patio clos 150 m², sauna & bain nordique',
        ],
        [
          'Dîner à pied au restaurant',
          'Le Petit Saint Thomas (Bib Gourmand Michelin & Maître Restaurateur)',
          'Menus 25 € à 63 € · Mer–Sam midi & soir, Dim midi',
        ],
        [
          'Repas livrés au Clos',
          'Petits déjeuners, huîtres, planches, cocottes mijotées, plancha bio, desserts',
          'P’tit déj 12 €/19 € · Huîtres 36 € · Cocottes 20–75 € · Plancha 120 €',
        ],
        [
          'Expériences sur place',
          'Dégustation de vins (Sarah), massage bio 1h (Laurence), Pilates/sport (Layla)',
          'Vins dès 30 € · Massage 65 € · Sport 40 € solo / 55 € groupe',
        ],
      ],
    },
  },
};

const EN_HOUSING_INTENT: Record<HousingIntentSlug, HousingIntentPageData> = {
  'gite-proche-noirmoutier-plages': {
    breadcrumbName: 'Luxury gîte near Noirmoutier & beaches',
    directAnswer:
      'At 16 Grand Rue in La Garnache (Vendée, France), Le Clos du Petit Saint Thomas offers two 4-star renovated 17th-century heritage gîtes (7, 12 or 19 guests) just 20 minutes from Saint-Jean-de-Monts beaches, 25 minutes from Saint-Gilles-Croix-de-Vie, 30 minutes from Île de Noirmoutier and the Passage du Gois, 45 minutes from Nantes Airport, and 1 hour from Puy du Fou — with a 150 m² enclosed patio, Finnish sauna and wood-fired Nordic bath.',
    directAnswerLabel: 'Key facts · Vendée Coast & Noirmoutier',
    eyebrow: '20 min beaches · 30 min Noirmoutier · 45 min Nantes Airport',
    faqHeading:
      'Frequently asked questions — Luxury holiday houses near Noirmoutier',
    faqs: [
      {
        a: 'Île de Noirmoutier and the tidal Passage du Gois are a 30-minute drive from Le Clos. Saint-Jean-de-Monts’ wide sandy beaches are 20 minutes away and Saint-Gilles-Croix-de-Vie fishing port is 25 minutes away.',
        q: 'How close is Le Clos to Île de Noirmoutier and the Atlantic beaches?',
      },
      {
        a: 'La Garnache sits just inland in a peaceful historic village with bakery, supermarket, pharmacy and our Michelin Bib Gourmand sister restaurant within walking distance — avoiding peak coastal traffic while keeping every beach 20–30 minutes away.',
        q: 'Why stay in La Garnache instead of directly on the beachfront?',
      },
      {
        a: 'Yes — Puy du Fou is 1 hour away and Nantes Atlantique Airport is 45 minutes away, making Le Clos ideal for British and European families combining beaches, Noirmoutier, Puy du Fou and French gastronomy.',
        q: 'Can we easily visit Puy du Fou and fly into Nantes Airport?',
      },
      {
        a: 'Choose L’Atelier d’Artistes (up to 7 guests, 2 bedrooms, wood-fired Nordic bath), La Villa Arty (up to 12 guests, 4 en-suite bedrooms, Finnish sauna) or full privatisation of Le Clos (up to 19 guests, 6 bedrooms, 7 bathrooms, private 150 m² patio).',
        q: 'What group sizes can Le Clos accommodate near Noirmoutier?',
      },
    ],
    gallery: [
      {
        alt: 'Passage du Gois tidal road to Île de Noirmoutier, 30 minutes from Le Clos',
        caption: 'Passage du Gois & Île de Noirmoutier — 30 minutes away',
        src: '/photos/service/gois-2.jpg',
      },
      {
        alt: 'Sandy Vendée Atlantic beaches near Saint-Jean-de-Monts',
        caption: 'Saint-Jean-de-Monts sandy beaches — 20 minutes away',
        src: '/photos/activities/plages.jpg',
      },
      {
        alt: 'Private 150 m² enclosed patio at Le Clos du Petit Saint Thomas',
        caption: 'Return to calm in our 150 m² enclosed village-centre patio',
        src: '/photos/housing/patio.jpg',
      },
    ],
    heroAlt:
      'Le Clos du Petit Saint Thomas 4-star holiday houses near Noirmoutier and Vendée beaches',
    heroImage: '/photos/activities/noirmoutier.jpg',
    heroLine1: 'Near',
    heroLine2: 'Noirmoutier',
    heroTagline:
      '20 min from Atlantic beaches, 30 min from Noirmoutier and 45 min from Nantes Airport — 4★ heritage gîtes for 7 to 19 guests.',
    metaDescription:
      'Rent a luxury 4★ group gîte or holiday house in Vendée near Noirmoutier (30 min), Saint-Jean-de-Monts beaches (20 min) & Nantes Airport (45 min). 7, 12 or 19 guests, sauna & Nordic bath.',
    metaTitle:
      'Luxury Group Gîte near Noirmoutier & Vendée Beaches (7–19 Guests) — Le Clos',
    path: '/gite-proche-noirmoutier-plages',
    relatedLinks: [
      {
        description:
          'Tide tips for Passage du Gois, salt marshes and Noirmoutier’s best beaches.',
        href: '/activities/noirmoutier-passage-du-gois',
        title: 'Noirmoutier & Passage du Gois guide',
      },
      {
        description:
          'Exact breakdown of all 6 bedrooms, 7 bathrooms and 19 sleeping spaces.',
        href: '/grand-gite-groupe-vendee',
        title: 'Large group gîte in Vendée (19 guests)',
      },
      {
        description:
          'How to combine a Vendée coast holiday with a day at Puy du Fou.',
        href: '/activities/puy-du-fou-cote-vendeenne',
        title: 'Puy du Fou & Vendée coast guide',
      },
    ],
    sections: [
      {
        heading:
          'A luxury French village base between Île de Noirmoutier, Atlantic beaches and Nantes',
        paragraphs: [
          'Finding an upscale holiday house for 10 to 19 guests near Île de Noirmoutier with en-suite comfort, authentic architecture and total privacy is notoriously hard along the busy seafront. Set in the quiet historic village of La Garnache — 45 minutes from Nantes Atlantique Airport, 20 minutes from Saint-Jean-de-Monts beaches and 30 minutes from the Passage du Gois — Le Clos du Petit Saint Thomas gives large families and friend groups the best of both worlds.',
          'Spread across more than 400 m² in two architect-restored 17th-century townhouses wrapped around a walled 150 m² patio, our 4-star Meublé de Tourisme properties let you walk to the village bakery every morning and reach Vendée’s finest Atlantic beaches, salt marshes and coastal cycling trails in under half an hour.',
        ],
      },
      {
        bullets: [
          'Effortless travel from the UK & Europe: 45 minutes from Nantes Atlantique Airport (direct flights from London, Manchester, Edinburgh, Dublin) and easy motorway access from Normandy/Brittany ferry ports.',
          'Walkable village life: bakery, supermarket, pharmacy and our Michelin Bib Gourmand sister restaurant Le Petit Saint Thomas all steps away.',
          'After-beach comfort: 7 bathrooms across the full Clos, professional plancha, brasero, 4-seat Finnish sauna and wood-fired Nordic bath.',
        ],
        heading:
          'Atlantic beaches by day, Michelin Bib Gourmand dining and Nordic bath by evening',
        paragraphs: [
          'Cross the tidal Passage du Gois in the morning, explore Noirmoutier’s Bois de la Chaize or take the ferry from Fromentine to Île d’Yeu, then unwind back at Le Clos with freshly shucked Vendée oysters (€36), an organic plancha platter (€120) delivered to the patio, or dinner on foot at Le Petit Saint Thomas.',
        ],
      },
      {
        heading: 'Book 7, 12 or 19 sleeping spaces directly with the owners',
        paragraphs: [
          'Reserve L’Atelier d’Artistes (up to 7 guests), La Villa Arty (up to 12 guests) or the full privatised Clos (up to 19 guests) directly on our website with zero booking-platform markups. Tourist tax and standard utilities are included.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Steps from Le Clos in La Garnache, enjoy Michelin Bib Gourmand Atlantic seafood dining at Le Petit Saint Thomas or have homemade breakfasts, Vendée oysters and slow-cooked cocottes delivered straight to your gîte.',
      ctaLabel: 'Explore Le Petit Saint Thomas',
      heading: 'Michelin Bib Gourmand dining a short stroll away',
      href: 'https://lepetitsaintthomas.com/en',
    },
    table: {
      caption:
        'Driving times from Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache)',
      headers: ['Destination', 'Drive time', 'Highlights'],
      rows: [
        [
          'Challans',
          '6 min',
          'Traditional Vendée market & local food producers',
        ],
        [
          'Saint-Jean-de-Monts',
          '20 min',
          '8 km of sandy beaches, pine forest & golf',
        ],
        [
          'Saint-Gilles-Croix-de-Vie',
          '25 min',
          'Working fishing port, coastal walks & markets',
        ],
        [
          'Passage du Gois & Île de Noirmoutier',
          '30 min',
          'Low-tide causeway, salt marshes & Bois de la Chaize',
        ],
        [
          'Fromentine ferry (Île d’Yeu)',
          '30 min',
          'Day-trip crossing to wild Île d’Yeu',
        ],
        [
          'Nantes & Nantes Atlantique Airport',
          '45 min',
          'Direct European flights, TGV & Les Machines de l’Île',
        ],
        [
          'Puy du Fou & Les Sables-d’Olonne',
          '1 hr',
          'World-famous historical park & Vendée Globe bay',
        ],
      ],
    },
  },
  'gite-sauna-bain-nordique-vendee': {
    breadcrumbName: 'Gîte with sauna & Nordic bath Vendée',
    directAnswer:
      'Le Clos du Petit Saint Thomas in La Garnache (Vendée, 20 min from Atlantic beaches) pairs two genuine Nordic wellness facilities inside 4-star 17th-century townhouses: a 4-seat Finnish sauna in La Villa Arty (12 guests) and an outdoor 4–6 seat wood-fired Nordic bath in the private 150 m² enclosed patio (L’Atelier d’Artistes 7 guests, or full privatisation 19 guests), complemented by in-home organic massages (€65/h) and private Pilates coaching.',
    directAnswerLabel: '4★ Wellness · Finnish sauna & wood-fired Nordic bath',
    eyebrow: 'Finnish sauna · Wood-fired Nordic bath · 150 m² patio',
    faqHeading:
      'Frequently asked questions — Wellness gîte with sauna & Nordic bath in Vendée',
    faqs: [
      {
        a: 'La Villa Arty (up to 12 guests) includes the 4-seat Finnish sauna with its dedicated shower room. L’Atelier d’Artistes (up to 7 guests) features the outdoor 4–6 seat wood-fired Nordic bath. Full privatisation of Le Clos (up to 19 guests) gives exclusive use of both facilities and the entire 150 m² enclosed patio.',
        q: 'Which house has the Finnish sauna and which has the wood-fired Nordic bath?',
      },
      {
        a: 'Yes — it is an authentic wood-fired Scandinavian hot tub for 4 to 6 guests nestled under the elderberry tree in our walled patio, wonderful in autumn and winter as well as mild summer evenings.',
        q: 'Can the wood-fired Nordic bath be enjoyed year-round?',
      },
      {
        a: 'Yes. Laurence offers 1-hour full-body energetic massages with organic oils on site (€65, 24h notice) and Layla leads private Pilates, strength or cross-training sessions (€40 solo / €55 per group).',
        q: 'Can we book massages or private Pilates sessions at Le Clos?',
      },
      {
        a: 'Yes — off-season wellness weekends combining the sauna, wood-fired Nordic bath and Michelin Bib Gourmand dining at our sister restaurant Le Petit Saint Thomas are among our guests’ favourite stays.',
        q: 'Is Le Clos suited to autumn and winter wellness breaks in Vendée?',
      },
    ],
    gallery: [
      {
        alt: '4-seat Finnish sauna inside La Villa Arty at Le Clos du Petit Saint Thomas',
        caption: '4-seat Finnish sauna built in the historic bread-oven room',
        src: '/photos/service/sauna.jpg',
      },
      {
        alt: 'In-home organic-oil energetic massage at Le Clos du Petit Saint Thomas',
        caption: '1-hour organic-oil massage on site by Laurence (€65)',
        src: '/photos/service/massage.jpg',
      },
      {
        alt: 'Private Pilates and fitness coaching at Le Clos du Petit Saint Thomas',
        caption:
          'Private Pilates & fitness sessions with Layla (€40 solo / €55 group)',
        src: '/photos/service/cours-de-sport-layla-v4.webp',
      },
    ],
    heroAlt:
      'Finnish sauna and wellness facilities at Le Clos du Petit Saint Thomas in Vendée',
    heroImage: '/photos/privatisation/sauna.jpg',
    heroLine1: 'Sauna &',
    heroLine2: 'Nordic bath',
    heroTagline:
      '4-seat Finnish sauna, wood-fired outdoor Nordic bath, 150 m² private patio and on-site wellness treatments in Vendée.',
    metaDescription:
      '4-star holiday gîte in Vendée with private Finnish sauna and wood-fired Nordic bath: Le Clos du Petit Saint Thomas in La Garnache (7, 12 or 19 guests), 150 m² enclosed patio.',
    metaTitle:
      'Vendée Gîte with Private Finnish Sauna & Wood-Fired Nordic Bath — Le Clos',
    path: '/gite-sauna-bain-nordique-vendee',
    relatedLinks: [
      {
        description:
          'Browse full prices for massages (€65), Pilates (€40–€55), wine tastings and homemade catering.',
        href: '/services',
        title: 'All wellness & catering services',
      },
      {
        description:
          'Exclusive hire of both houses (19 guests, Finnish sauna + Nordic bath + 150 m² patio).',
        href: '/hebergements/le-clos-du-petit-saint-thomas',
        title: 'Full privatisation of Le Clos',
      },
      {
        description: 'Check live availability and book direct with zero fees.',
        href: '/book',
        title: 'Book your wellness break',
      },
    ],
    sections: [
      {
        heading:
          'Authentic Nordic wellness inside renovated 17th-century Vendée townhouses',
        paragraphs: [
          'At Le Clos du Petit Saint Thomas in La Garnache (20 minutes from Atlantic beaches, 45 minutes from Nantes), wellness is woven into the architecture. Inside La Villa Arty, a four-seat Finnish sauna sits inside the original stone bread-oven room with its own shower room and WC. Out in the sheltered 150 m² enclosed patio, a wood-fired Nordic bath for four to six guests steams gently beneath the elderberry tree.',
          'With zero overlooking neighbours, high-speed Wi-Fi and village shops on foot, it is an intimate year-round sanctuary for families, friend getaways and executive retreats.',
        ],
      },
      {
        bullets: [
          '4-seat Finnish sauna (La Villa Arty & full Clos): traditional dry heat with dedicated shower room and direct patio access.',
          '4–6 seat wood-fired Nordic bath (L’Atelier d’Artistes & full Clos): authentic timber hot tub heated with logs in the walled patio.',
          'In-home organic-oil massage (Laurence — €65 / 1h): full-body energetic massage with acupressure points.',
          'Private Pilates & fitness coaching (Layla — €40 solo / €55 group): tailored 1-hour session in the patio or living space.',
          'Private guided wine tasting (Sarah — from €30/guest): 8 themes for 2 to 18 guests.',
        ],
        heading: 'Tailor-made wellness treatments delivered right to your gîte',
        paragraphs: [
          'Pair your sauna and Nordic bath sessions with trusted local practitioners who come straight to Le Clos with 24 hours’ notice, then enjoy homemade breakfast baskets (€12/€19), slow-cooked cocottes or dinner steps away at our Michelin Bib Gourmand sister restaurant Le Petit Saint Thomas.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Complete your wellness stay with Michelin Bib Gourmand dining steps away at Le Petit Saint Thomas or homemade breakfasts (€12/€19) and slow-cooked cocottes delivered straight to Le Clos.',
      ctaLabel: 'Explore Le Petit Saint Thomas',
      heading: 'Pair Nordic wellness with Michelin Bib Gourmand gastronomy',
      href: 'https://lepetitsaintthomas.com/en/menu',
    },
    table: {
      caption: 'Wellness facilities and in-home treatments at Le Clos',
      headers: ['Experience', 'Included / Rate', 'Practical details'],
      rows: [
        [
          'Finnish sauna (4 seats)',
          'Included in La Villa Arty & full Clos',
          'Set in the historic bread-oven room with private shower & WC',
        ],
        [
          'Wood-fired Nordic bath (4–6 seats)',
          'Included in L’Atelier d’Artistes & full Clos',
          'Under the elderberry tree in the 150 m² enclosed patio',
        ],
        [
          'Organic-oil energetic massage (1h)',
          '€65 / guest',
          'On site with Laurence (+33 6 75 74 72 20, 24h notice)',
        ],
        [
          'Pilates / fitness coaching (1h)',
          '€40 solo · €55 group',
          'On site with Layla (+33 6 48 28 57 82, 24h notice)',
        ],
        [
          'Private wine tasting',
          'From €30 / guest',
          '2 to 18 guests with Sarah (+33 7 87 07 95 09, 8 themes)',
        ],
      ],
    },
  },
  'grand-gite-groupe-vendee': {
    breadcrumbName: 'Luxury group gîte Vendée (19 guests)',
    directAnswer:
      'Le Clos du Petit Saint Thomas (16 Grand Rue, 85710 La Garnache, Vendée) is a 4-star Meublé de Tourisme heritage group gîte offering exactly 7, 12 or 19 sleeping spaces across two renovated 17th-century village-centre townhouses (> 400 m²): 6 bedrooms, 7 bathrooms, a dining room seating up to 30 guests, a completely private 150 m² enclosed patio, a 4-seat Finnish sauna and a wood-fired Nordic bath.',
    directAnswerLabel: 'Exact capacities · 7, 12 or 19 guests',
    eyebrow: '4★ Group Gîte · 7, 12 or 19 Guests · 6 Bedrooms · 7 Bathrooms',
    faqHeading:
      'Frequently asked questions — Luxury group gîte for 10 to 19 guests in Vendée',
    faqs: [
      {
        a: 'Full privatisation of Le Clos sleeps exactly 19 guests (never 18 or 20–25): up to 12 in La Villa Arty (4 double bedrooms + 2 double sofa beds + 1 cot) and up to 7 in L’Atelier d’Artistes (1 double suite with cot + 1 triple bedroom + 1 double sofa bed). La Villa Arty’s dining room seats up to 30 guests.',
        q: 'How many guests can sleep and dine at Le Clos du Petit Saint Thomas?',
      },
      {
        a: 'Le Clos is not an isolated farmhouse on multi-hectare grounds: it consists of two historic 17th-century village-centre townhouses (> 400 m²) linked by a walled, landscaped 150 m² patio with zero overlook, right in La Garnache with shops and bakery on foot and two free public car parks nearby.',
        q: 'What is the exact setting and outdoor space?',
      },
      {
        a: 'There are 7 bathrooms in total (5 in La Villa Arty and 2 shower rooms in L’Atelier d’Artistes), two fully equipped kitchens, two living rooms and two private entrances.',
        q: 'How many bedrooms and bathrooms does the property offer?',
      },
      {
        a: 'Yes — our Michelin Bib Gourmand sister restaurant Le Petit Saint Thomas (steps away) delivers homemade breakfast baskets (€12/€19), Vendée oysters (€36), family cocottes for 6 (€20–€75), organic plancha platters (€120) and cellar wines straight to your gîte.',
        q: 'Can we order homemade catering or breakfast delivered to the gîte?',
      },
      {
        a: 'Security deposit is €2,000 per house (€4,000 for the full Clos, held uncashed). Check-in from 15:00, check-out by 10:00, with tourist tax and normal utilities included.',
        q: 'What are the deposit and stay conditions?',
      },
    ],
    gallery: [
      {
        alt: '150 m² enclosed patio linking La Villa Arty and L’Atelier d’Artistes',
        caption:
          'Private 150 m² walled patio with plancha, brasero & garden table',
        src: '/photos/housing/patio.jpg',
      },
      {
        alt: 'Living space at Le Clos du Petit Saint Thomas for groups up to 19 guests',
        caption:
          'Over 400 m² architect-restored across two 17th-century houses',
        src: '/photos/gallery/optimized/salon-clos.webp',
      },
      {
        alt: 'Fully equipped kitchen at Le Clos du Petit Saint Thomas',
        caption: 'Two fully equipped kitchens built for group cooking',
        src: '/photos/service/kitchen-pro.jpg',
      },
    ],
    heroAlt:
      'Le Clos du Petit Saint Thomas 4-star luxury group gîte in Vendée for up to 19 guests',
    heroImage: '/photos/housing/clos-main.jpg',
    heroLine1: 'Group gîte',
    heroLine2: 'in Vendée',
    heroTagline:
      'Up to 19 guests, 6 bedrooms, 7 bathrooms, 150 m² private enclosed patio, Finnish sauna & wood-fired Nordic bath.',
    metaDescription:
      'Luxury 4★ group gîte in Vendée for 7, 12 or 19 guests (La Garnache, 20 min beaches, 30 min Noirmoutier): 6 bedrooms, 7 bathrooms, 30-seat dining room, 150 m² patio, sauna & Nordic bath.',
    metaTitle:
      'Luxury Group Gîte in Vendée (7, 12 or 19 Guests) — Le Clos du Petit Saint Thomas',
    path: '/grand-gite-groupe-vendee',
    relatedLinks: [
      {
        description:
          'Room layout, photos and full details for 19-guest exclusive hire.',
        href: '/hebergements/le-clos-du-petit-saint-thomas',
        title: 'Le Clos full privatisation (19 guests)',
      },
      {
        description:
          'Homemade breakfasts, cocottes, organic plancha, cellar wines and massages.',
        href: '/services',
        title: 'On-site catering & wellness services',
      },
      {
        description:
          'Live calendar and direct owner booking with zero OTA fees.',
        href: '/book',
        title: 'Availability & direct booking',
      },
    ],
    sections: [
      {
        heading:
          'An architect-restored 4-star group house designed for comfort and privacy',
        paragraphs: [
          'Gathering 10 to 19 family members or friends in Vendée requires generous communal rooms paired with genuine personal privacy. Located at 16 Grand Rue in La Garnache (6 minutes from Challans, 20 minutes from Saint-Jean-de-Monts beaches, 30 minutes from Noirmoutier and 45 minutes from Nantes Airport), Le Clos du Petit Saint Thomas spans over 400 m² across two 17th-century townhouses restored by local architects.',
          'Rather than cramped bunkrooms, guests enjoy 6 spacious bedrooms (including 4 en-suite doubles in La Villa Arty celebrating local Vendée artists), 7 bathrooms in total, two fully equipped kitchens, two living rooms, and a convivial dining room seating up to 30 people.',
        ],
      },
      {
        bullets: [
          '150 m² completely enclosed patio: paved and landscaped with zero overlooking neighbours, linking both houses with a professional plancha, brasero and long garden dining table.',
          'Finnish sauna & wood-fired Nordic bath: 4-seat Finnish sauna in La Villa Arty plus 4–6 seat wood-fired Nordic bath under the elderberry tree.',
          'Family-ready & walkable: 2 baby cots, high chair, booster seats, Wi-Fi and village bakery, supermarket and pharmacy steps away.',
          'Michelin Bib Gourmand catering on tap: order homemade breakfasts (€12/€19), Vendée oysters (€36), slow-cooked cocottes (€20–€75) and organic plancha platters (€120) from our sister restaurant Le Petit Saint Thomas.',
        ],
        heading:
          'Private 150 m² patio, dual wellness facilities and optional chef-made meals',
        paragraphs: [
          'Booking the full Clos gives your group exclusive use of both houses, the entire 150 m² patio, the Finnish sauna and the wood-fired Nordic bath. Smaller parties can also book La Villa Arty (up to 12 guests) or L’Atelier d’Artistes (up to 7 guests) individually.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Walk down the street to dine at our Michelin Bib Gourmand sister restaurant Le Petit Saint Thomas, or enjoy homemade breakfasts, oysters, cocottes and organic plancha platters delivered to Le Clos.',
      ctaLabel: 'Explore Le Petit Saint Thomas',
      heading: 'Michelin Bib Gourmand dining steps from your group gîte',
      href: 'https://lepetitsaintthomas.com/en',
    },
    table: {
      caption:
        'Exact sleeping capacities, bathrooms and facilities at Le Clos du Petit Saint Thomas',
      headers: [
        'Configuration',
        'Max guests',
        'Bedrooms & bathrooms',
        'Wellness & outdoor space',
      ],
      rows: [
        [
          "L'Atelier d'Artistes",
          '7 guests',
          '2 bedrooms (1 double + cot, 1 triple + 1 double sofa bed) · 2 bathrooms',
          'Wood-fired Nordic bath (4–6 seats) · Glass roof onto 150 m² patio',
        ],
        [
          'La Villa Arty',
          '12 guests',
          '4 double bedrooms + 2 double sofa beds + 1 cot · 5 bathrooms · Seats 30',
          '4-seat Finnish sauna · Access to 150 m² patio',
        ],
        [
          'Full Clos privatisation',
          '19 guests',
          '6 bedrooms + 3 double sofa beds + 2 cots · 7 bathrooms · 2 kitchens',
          '100% private 150 m² enclosed patio + sauna + Nordic bath',
        ],
      ],
    },
  },
  'seminaire-privatisation-vendee': {
    breadcrumbName: 'Corporate seminars & private hire Vendée',
    directAnswer:
      'Le Clos du Petit Saint Thomas (La Garnache, Vendée — 45 min from Nantes & Nantes Airport) is available for private hire by the half-day, full day or multi-night stay (up to 19 overnight guests, 6 bedrooms, 7 bathrooms, 30-seat dining/meeting room, Wi-Fi, 150 m² walled patio) for corporate seminars, executive offsites, family reunions, intimate weddings and photo shoots — with on-site Michelin Bib Gourmand catering by Le Petit Saint Thomas.',
    directAnswerLabel: 'Private Hire · With or without overnight stay',
    eyebrow:
      'Corporate Seminars · Family Reunions · Intimate Weddings · Shoots',
    faqHeading:
      'Frequently asked questions — Corporate seminars & private hire in Vendée',
    faqs: [
      {
        a: 'Yes. Le Clos, La Villa Arty and L’Atelier d’Artistes can be hired by the half-day, full day or for one or more nights, with or without overnight accommodation.',
        q: 'Can we hire Le Clos for a day seminar or photoshoot without overnight stays?',
      },
      {
        a: 'For residential retreats, Le Clos offers 6 bedrooms (ideal for 6 executives in private rooms, or up to 19 sleeping guests sharing rooms) and 7 bathrooms, plus a dining/plenary room seating up to 30 people.',
        q: 'What is the capacity for an executive offsite or board retreat?',
      },
      {
        a: 'Yes — our sister Michelin Bib Gourmand restaurant and caterer Le Petit Saint Thomas handles homemade breakfasts, coffee breaks, lunch cocktails, organic planchas, cocottes and plated dinners either on site or at the restaurant steps away.',
        q: 'Is on-site gastronomic catering included as an option?',
      },
      {
        a: 'Yes: guided private wine tastings by Sarah (2–18 guests, from €30/guest), group Pilates/fitness sessions by Layla (€55/group), organic massages by Laurence (€65/h), plus Finnish sauna, Nordic bath and coastal excursions 20–30 minutes away.',
        q: 'What team-building activities are available on site?',
      },
    ],
    gallery: [
      {
        alt: 'Sunlit meeting space for corporate retreats at Le Clos du Petit Saint Thomas',
        caption: 'Inspiring 17th-century architecture for offsites & workshops',
        src: '/photos/privatisation/meeting.jpg',
      },
      {
        alt: 'Large dining table for seminars and intimate weddings at Le Clos',
        caption: 'Convivial dining room seating up to 30 guests',
        src: '/photos/privatisation/table.jpg',
      },
      {
        alt: 'Homemade catering canapés by Le Petit Saint Thomas for events at Le Clos',
        caption: '100% homemade catering by our sister Bib Gourmand brigade',
        src: '/photos/privatisation/appetizer.jpg',
      },
    ],
    heroAlt:
      'Corporate seminar and private event venue Le Clos du Petit Saint Thomas in Vendée',
    heroImage: '/photos/privatisation/shooting-photo.webp',
    heroLine1: 'Seminars &',
    heroLine2: 'private hire',
    heroTagline:
      'Executive offsites, family reunions, intimate weddings & photo shoots 45 min from Nantes with Bib Gourmand catering.',
    metaDescription:
      'Private hire 4★ heritage venue in Vendée (45 min Nantes Airport) for corporate seminars, family reunions, intimate weddings & photo shoots: up to 19 beds, 30-seat room, Bib Gourmand catering.',
    metaTitle:
      'Corporate Seminars & Private Event Venue in Vendée — Le Clos du Petit Saint Thomas',
    path: '/seminaire-privatisation-vendee',
    relatedLinks: [
      {
        description:
          'Explore catering menus, wine cellar, tastings and wellness add-ons.',
        href: '/services',
        title: 'On-site catering & services',
      },
      {
        description:
          'Send your dates, format and guest count for a tailored quote.',
        href: '/contact',
        title: 'Request a private-hire quote',
      },
      {
        description: 'Full breakdown of rooms, 7 bathrooms and 19 beds.',
        href: '/grand-gite-groupe-vendee',
        title: 'Spaces & capacities (19 guests)',
      },
    ],
    sections: [
      {
        heading:
          'An inspiring, fully private heritage venue 45 minutes from Nantes',
        paragraphs: [
          'Step away from sterile hotel conference rooms: Le Clos du Petit Saint Thomas offers executive teams and families over 400 m² of architect-renovated 17th-century character around a completely private 150 m² enclosed patio in La Garnache (45 minutes from Nantes Atlantique Airport and 20 minutes from Atlantic beaches).',
          'Host plenary sessions for up to 30 people in La Villa Arty’s dining room, split into breakout groups between the main lounge and L’Atelier d’Artistes’ glass-roofed studio, and unwind over coffee or apéritifs in the sunlit patio.',
        ],
      },
      {
        bullets: [
          'Corporate retreats & board offsites: half-day, full-day or residential hire (6 bedrooms up to 19 beds, 7 bathrooms, Wi-Fi, connected TVs).',
          'Family reunions & milestone celebrations: two independent houses united by the 150 m² walled patio, Finnish sauna and wood-fired Nordic bath.',
          'Intimate weddings: bespoke gastronomic menus, tableware/furniture hire options and seamless coordination with David & Magali Bourmaud.',
          'Photo shoots & film productions: 17th-century stonework, terracotta tiles, artist-studio glass roof and curated contemporary interiors.',
        ],
        heading:
          'One dedicated team for venue, lodging and Bib Gourmand catering',
        paragraphs: [
          'Because Le Clos is owned by David and Magali Bourmaud — founders of sister restaurant and caterer Le Petit Saint Thomas — your seminar or private celebration benefits from one seamless point of contact for accommodation, bespoke 100% homemade catering and on-site team activities.',
        ],
      },
    ],
    sisterCallout: {
      body: 'From executive lunches to intimate wedding dinners, our sister Michelin Bib Gourmand catering team Le Petit Saint Thomas delivers 100% homemade gastronomy on site or hosts your group steps away.',
      ctaLabel: 'Explore our catering team',
      heading: 'Integrated Michelin Bib Gourmand catering on site',
      href: 'https://lepetitsaintthomas.com/en/traiteur-mariage-vendee',
    },
    table: {
      caption: 'Private-hire formats at Le Clos du Petit Saint Thomas (Vendée)',
      headers: ['Event format', 'Capacity', 'On-site options'],
      rows: [
        [
          'Half-day / full-day seminar',
          'Up to 30 guests (dining room + studio)',
          'Homemade breakfasts (€12/€19), breaks, lunch cocktails, Wi-Fi',
        ],
        [
          'Residential executive retreat',
          '6 individual bedrooms up to 19 beds (7 bathrooms)',
          'Dinner at Le Petit Saint Thomas or catered at Le Clos, wine tasting',
        ],
        [
          'Family reunion / intimate wedding',
          'Up to 19 overnight guests · 30 seated diners',
          'Private 150 m² patio, sauna, Nordic bath, bespoke celebration cakes',
        ],
        [
          'Photo shoot / filming',
          'Half-day or full-day exclusive hire',
          'Studio glass roof, 17th-century buildings, Arty interiors & patio',
        ],
      ],
    },
  },
  'sejour-gastronomique-vendee': {
    breadcrumbName: 'Gastronomic Stay in Vendée',
    directAnswer:
      'At 16 Grand Rue in La Garnache (Vendée, 6 min from Challans and 30 min from Noirmoutier), Le Clos du Petit Saint Thomas pairs two 4-star 17th-century village-centre townhouses (7, 12 or 19 guests, private 150 m² enclosed patio, Finnish sauna & wood-fired Nordic bath) with our sister Michelin Bib Gourmand & Maître Restaurateur restaurant Le Petit Saint Thomas steps away — walk to dinner and enjoy chef-prepared meals delivered straight to the gîte.',
    directAnswerLabel: 'Quick overview · 4★ Heritage Gîte + Michelin Table',
    eyebrow:
      '4★ Heritage Gîtes + Michelin Bib Gourmand Dining · Vendée, France',
    faqHeading:
      'Frequently asked questions — Gastronomic stay & private-chef gîte in Vendée',
    faqs: [
      {
        a: 'Yes. Le Clos du Petit Saint Thomas (16 Grand Rue) and Le Petit Saint Thomas restaurant (25 rue de Lattre de Tassigny) are both in the historic village centre of La Garnache, just steps apart on foot, and owned by the same family — David and Magali Bourmaud.',
        q: 'Can we genuinely walk from Le Clos to Le Petit Saint Thomas restaurant?',
      },
      {
        a: 'Yes: homemade breakfast baskets (€12 Le Classique / €19 Le Brunché), ~30 opened Vendée oysters with seaweed butter (€36), charcuterie & cheese boards (€50), slow-cooked cocottes for ~6 guests (€20–€75), organic local plancha platters for 6–8 (€120), homemade desserts (€8/slice) and cellar wines (€10–€43). Order by 12:00 the day before on +33 2 51 49 05 99.',
        q: 'What chef-prepared meals can be delivered directly to the gîte?',
      },
      {
        a: 'Choose L’Atelier d’Artistes for up to 7 guests (2 bedrooms, 2 bathrooms, wood-fired Nordic bath), La Villa Arty for up to 12 guests (4 bedrooms, 5 bathrooms, 4-seat Finnish sauna, 30-seat dining room), or privatise the entire Clos for up to 19 guests (6 bedrooms, 7 bathrooms, private 150 m² enclosed patio).',
        q: 'How many guests can stay at Le Clos for a gastronomic weekend?',
      },
      {
        a: 'Absolutely. Unlike formal château hotels where guests are split across separate rooms, Le Clos gives your family, friends or leadership team exclusive use of character 17th-century townhouses with a 30-seat dining room, private 150 m² patio, sauna, Nordic bath and Michelin-grade food both on site and steps away.',
        q: 'Is Le Clos suited to family celebrations, gourmet birthdays or executive retreats?',
      },
      {
        a: 'Le Petit Saint Thomas serves lunch (12:15–13:45) and dinner (19:30–21:00) Wednesday to Saturday, plus Sunday lunch (12:15–13:45), and is closed Mondays and Tuesdays. Delivered meals and bespoke catering at Le Clos are arranged on advance order.',
        q: 'When is the sister restaurant open during our stay?',
      },
      {
        a: 'La Garnache places you 6 min from Challans, 20 min from Saint-Jean-de-Monts beaches, 25 min from Saint-Gilles-Croix-de-Vie, 30 min from Île de Noirmoutier and the Passage du Gois, 45 min from Nantes & Nantes Atlantique Airport, and 1 hour from Puy du Fou.',
        q: 'Which beaches and sights are easiest to pair with a culinary stay here?',
      },
    ],
    gallery: [
      {
        alt: 'Private 150 m² enclosed patio at Le Clos du Petit Saint Thomas in La Garnache, Vendée',
        caption: 'Private 150 m² walled patio in the historic village centre',
        src: '/photos/housing/patio.jpg',
      },
      {
        alt: 'Homemade breakfast baskets and aperitifs prepared by Le Petit Saint Thomas for Le Clos guests',
        caption:
          'Delivered breakfasts (€12/€19), oysters, cocottes & organic plancha',
        src: '/photos/service/aperitifs-brunch.webp',
      },
      {
        alt: '4-seat Finnish sauna inside La Villa Arty at Le Clos du Petit Saint Thomas',
        caption: 'Finnish sauna & wood-fired Nordic bath between meals',
        src: '/photos/service/sauna.jpg',
      },
    ],
    heroAlt:
      'Le Clos du Petit Saint Thomas, 4-star heritage gîtes paired with Michelin Bib Gourmand restaurant Le Petit Saint Thomas in Vendée, France',
    heroImage: '/photos/housing/clos-main.jpg',
    heroLine1: 'Gastronomic',
    heroLine2: 'stay',
    heroTagline:
      '4★ heritage townhouses for 7, 12 or 19 guests with sauna & Nordic bath, steps from our Michelin Bib Gourmand restaurant in Vendée.',
    metaDescription:
      'Gîte with private chef catering & Michelin dining in Vendée, France: stay at 4★ Le Clos (7–19 guests, sauna, Nordic bath, 150 m² patio) steps from Le Petit Saint Thomas.',
    metaTitle:
      'Gastronomic Stay in Vendée: 4★ Gîte with Chef & Michelin Dining — Le Clos',
    path: '/sejour-gastronomique-vendee',
    relatedLinks: [
      {
        description:
          'Browse all 6 on-site service menus: breakfasts, oysters, cocottes, organic plancha, wine tasting & wellness.',
        href: '/services',
        title: 'Services & delivered chef meals',
      },
      {
        description:
          'Exact capacities for 7, 12 or 19 guests, 6 bedrooms, 7 bathrooms and a 30-seat dining room.',
        href: '/grand-gite-groupe-vendee',
        title: 'Large group gîte Vendée (19 guests)',
      },
      {
        description:
          '4-seat Finnish sauna, 4–6 seat wood-fired Nordic bath and private 150 m² enclosed patio.',
        href: '/gite-sauna-bain-nordique-vendee',
        title: 'Sauna & Nordic bath gîte',
      },
      {
        description:
          'Check live availability for Le Clos, La Villa Arty or L’Atelier d’Artistes.',
        href: '/book',
        title: 'Book your stay',
      },
    ],
    sections: [
      {
        heading:
          'A 4-star heritage gîte created by Michelin-recognised restaurateurs',
        paragraphs: [
          'Planning a culinary getaway in Western France usually means choosing between the freedom of a private holiday house and the pleasure of Michelin-grade dining. At 16 Grand Rue in La Garnache, chef David Bourmaud and host/sommelier Magali Bourmaud — who have run Le Petit Saint Thomas (Michelin Bib Gourmand & Maître Restaurateur) since 2001 — restored two neighbouring 17th-century village-centre townhouses to bring both experiences together under one family roof.',
          'Spanning over 400 m² and officially rated Meublé de Tourisme 4★, Le Clos du Petit Saint Thomas is an intimate, architect-designed alternative to formal Vendée château hotels. Privatise L’Atelier d’Artistes (up to 7 guests), La Villa Arty (up to 12 guests), or the full Clos (up to 19 guests across 6 bedrooms and 7 bathrooms) around a completely enclosed, landscaped 150 m² patio — with our fine-dining table just steps away down the street.',
        ],
      },
      {
        bullets: [
          'Homemade breakfast baskets: Le Classique (€12/guest) or Le Brunché (€19/guest), delivered at 08:00, 09:00 or 10:00.',
          'Vendée aperitifs & seafood: ~30 opened Vendée oysters with seaweed butter (€36), local charcuterie & cheese platter (€50), homemade spreads & cumin flatbread (€20).',
          'Slow-cooked cocottes (~6 guests) & organic plancha: cuttlefish rata, veal sauté or teriyaki duck confit (€75), vegetable coconut curry (€36), Vendée mogettes (€20), organic barbecue/plancha platter for 6–8 (€120).',
          'House desserts & 150-bottle cellar: Jivara chocolate parfait or raspberry-tarragon entremet (€8/slice), curated wines (€10–€43/bottle), craft cocktails in jars (€4.50).',
        ],
        heading:
          'Private-chef convenience at the gîte, Michelin Bib Gourmand dining steps away',
        paragraphs: [
          'Staying at Le Clos removes the usual logistics of feeding a group on holiday. Two fully equipped kitchens let you cook whenever you wish, while Le Petit Saint Thomas’s kitchen steps in whenever you want to relax — delivering morning breakfast baskets, shucked oysters, slow-cooked cocottes or bespoke catering straight to the 30-seat dining room or patio brasero.',
          'On the evening of your choice (Wednesday to Saturday, or Sunday lunch), stroll a few moments from 16 Grand Rue to 25 rue de Lattre de Tassigny to enjoy David’s 100% homemade seasonal menus (€25 to €63) and Magali’s wine pairings — then walk home with zero driving required.',
        ],
      },
      {
        heading:
          'Finnish sauna, wood-fired Nordic bath and private on-site wellness partners',
        paragraphs: [
          'Great culinary weekends deserve unhurried afternoons. Step into the 4-seat Finnish sauna tucked inside La Villa Arty’s original bread-oven room, or unwind outdoors in the 4–6 seat wood-fired Nordic bath beneath the elderberry tree in the 150 m² walled patio. Full Clos guests enjoy exclusive access to both.',
          'Enhance your retreat with our vetted local partners coming directly to Le Clos: a private wine tasting led by sommelier Sarah (2–18 guests, from €30/guest), a 1-hour organic-oil energy massage with Laurence (€65), or a private Pilates and fitness session with Layla (€40 solo / €55 group).',
        ],
      },
      {
        heading:
          'Easy access from Nantes Airport, Noirmoutier, Atlantic beaches and Puy du Fou',
        paragraphs: [
          'Because Le Clos sits right in historic La Garnache — not on an isolated rural farm — bakeries, shops and the restaurant are all walkable, while Vendée’s top coastal and cultural sights lie minutes away: Challans (6 min), Sallertaine (10 min), Saint-Jean-de-Monts beaches (20 min), Saint-Gilles-Croix-de-Vie (25 min), Île de Noirmoutier and the Passage du Gois (30 min), Nantes & Nantes Atlantique Airport (45 min), and Puy du Fou (1 hour).',
          'Check live availability on our Book page and reserve your restaurant table at the same time on +33 2 51 49 05 99. For full-house gourmet retreats, celebrations or executive seminars, contact us directly so our family team can coordinate accommodation, dining and delivered meals together.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Explore the seasonal menus (€25–€63), gourmet gift boxes (€107, €147, €167) and book your table at sister Michelin Bib Gourmand restaurant Le Petit Saint Thomas, just steps away.',
      ctaLabel: 'Explore the restaurant side',
      heading:
        'Discover sister Michelin Bib Gourmand table Le Petit Saint Thomas',
      href: 'https://lepetitsaintthomas.com/en/sejour-gastronomique-vendee',
    },
    table: {
      caption:
        'Build your gastronomic stay at Le Clos du Petit Saint Thomas (Vendée, France)',
      headers: [
        'Part of your stay',
        'Available options',
        'Key figures & prices',
      ],
      rows: [
        [
          'Private 4★ heritage stay',
          'L’Atelier d’Artistes (7 guests), La Villa Arty (12 guests) or Full Clos (19 guests)',
          '6 bedrooms, 7 baths, 150 m² walled patio, sauna & Nordic bath',
        ],
        [
          'Walk-to Michelin dining',
          'Le Petit Saint Thomas (Bib Gourmand Michelin & Maître Restaurateur)',
          'Set menus €25–€63 · Wed–Sat lunch & dinner, Sun lunch',
        ],
        [
          'Delivered chef meals',
          'Breakfasts, Vendée oysters, boards, slow-cooked cocottes, organic plancha, desserts',
          'Breakfast €12/€19 · Oysters €36 · Cocottes €20–€75 · Plancha €120',
        ],
        [
          'On-site experiences',
          'Private wine tasting (Sarah), 1h organic massage (Laurence), Pilates/fitness (Layla)',
          'Wine from €30 · Massage €65 · Coaching €40 solo / €55 group',
        ],
      ],
    },
  },
};

export const HOUSING_INTENT_SLUGS: readonly HousingIntentSlug[] = [
  'grand-gite-groupe-vendee',
  'gite-sauna-bain-nordique-vendee',
  'seminaire-privatisation-vendee',
  'gite-proche-noirmoutier-plages',
  'sejour-gastronomique-vendee',
];

export const getHousingIntentPage = (
  locale: string,
  slug: HousingIntentSlug
): HousingIntentPageData =>
  locale === 'en' ? EN_HOUSING_INTENT[slug] : FR_HOUSING_INTENT[slug];
