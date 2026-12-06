// Authoritative FR + EN editorial intent pages for lepetitsaintthomas.com.
// Every page follows the proven Vendée authority format:
//   - Direct answer in the first 60 words
//   - 950–1,400 words of authentic, grounded Michelin Bib Gourmand & Maître Restaurateur copy
//   - Structured comparison / pricing / distance table
//   - Authentic photography from public/photos/
//   - FAQ section paired with FAQPage JSON-LD
//   - Booking / quote / gift-box CTAs + sister property cross-link

export type RestaurantIntentSlug =
  | 'restaurant-gastronomique-challans'
  | 'traiteur-mariage-vendee'
  | 'bon-cadeau-restaurant-vendee'
  | 'restaurant-gastronomique-noirmoutier-nantes'
  | 'sejour-gastronomique-vendee';

export interface IntentTable {
  readonly caption: string;
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

export interface IntentSection {
  readonly bullets?: readonly string[];
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

export interface IntentFaq {
  readonly a: string;
  readonly q: string;
}

export interface IntentCta {
  readonly external?: boolean;
  readonly href: string;
  readonly label: string;
  readonly primary?: boolean;
}

export interface RestaurantIntentPageData {
  readonly breadcrumbName: string;
  readonly ctaBody: string;
  readonly ctaHeading: string;
  readonly ctas: readonly IntentCta[];
  readonly directAnswer: string;
  readonly directAnswerLabel: string;
  readonly eyebrow: string;
  readonly faqHeading: string;
  readonly faqs: readonly IntentFaq[];
  readonly gallery: readonly {
    readonly alt: string;
    readonly caption: string;
    readonly src: string;
  }[];
  readonly heroAlt: string;
  readonly heroImage: string;
  readonly metaDescription: string;
  readonly metaTitle: string;
  readonly path: `/${RestaurantIntentSlug}`;
  readonly relatedLinks: readonly {
    readonly description: string;
    readonly href: string;
    readonly title: string;
  }[];
  readonly sections: readonly IntentSection[];
  readonly sisterCallout: {
    readonly body: string;
    readonly ctaLabel: string;
    readonly heading: string;
    readonly href: string;
  };
  readonly table: IntentTable;
  readonly title: string;
}

const FR_PAGES: Record<RestaurantIntentSlug, RestaurantIntentPageData> = {
  'bon-cadeau-restaurant-vendee': {
    breadcrumbName: 'Bon cadeau restaurant Vendée',
    ctaBody:
      'Commandez votre coffret cadeau en ligne en deux minutes (paiement sécurisé PayPal, Apple Pay ou carte bancaire, bon imprimable reçu par e-mail) ou retirez un bon papier directement au restaurant à La Garnache.',
    ctaHeading: 'Offrir une escapade gourmande au Petit Saint Thomas',
    ctas: [
      {
        href: '/offer',
        label: 'Commander un coffret cadeau',
        primary: true,
      },
      {
        href: '/menu',
        label: 'Découvrir les menus de saison',
      },
      {
        href: '/booking',
        label: 'Réserver avec un bon cadeau',
      },
    ],
    directAnswer:
      'Le Petit Saint Thomas à La Garnache (Vendée, à 6 min de Challans) propose quatre coffrets et bons cadeaux gastronomiques pour 2 personnes, valables 1 an à compter de la date d’achat : Coffret Saint Thomas (107 €), Coffret Maraîchin (147 €), Coffret Découverte 5 services (167 €) et Coffret Sur Mesure du montant libre, payables en ligne avec réception immédiate par e-mail ou en bon papier sur place.',
    directAnswerLabel: 'L’essentiel en 30 secondes',
    eyebrow: 'Coffrets cadeaux gastronomiques · Vendée · Valables 1 an',
    faqHeading: 'Questions fréquentes sur nos bons cadeaux en Vendée',
    faqs: [
      {
        a: 'Tous les coffrets et bons cadeaux du Petit Saint Thomas sont valables 1 an à partir de la date d’achat, aux jours et horaires d’ouverture du restaurant (mercredi au samedi midi et soir, dimanche midi).',
        q: 'Quelle est la durée de validité d’un bon cadeau au Petit Saint Thomas ?',
      },
      {
        a: 'Les coffrets Saint Thomas (107 €), Maraîchin (147 €) et Découverte (167 €) sont des formules complètes tout compris pour deux convives : apéritif, menu gastronomique complet, 4 verres de vin sélectionnés par Magali Bourmaud et 2 boissons chaudes.',
        q: 'Que comprennent exactement les coffrets à 107 €, 147 € et 167 € ?',
      },
      {
        a: 'Oui. Dès votre paiement en ligne (PayPal, Apple Pay ou carte bancaire), vous recevez automatiquement un e-mail contenant votre bon cadeau prêt à imprimer et à offrir — idéal pour un cadeau de dernière minute. Vous pouvez également passer au restaurant à La Garnache repartir avec un bon cadeau papier.',
        q: 'Peut-on recevoir un bon cadeau immédiatement par e-mail ou en version papier ?',
      },
      {
        a: 'Le Coffret Sur Mesure permet de choisir librement le montant que vous souhaitez offrir. Vos proches le dépensent en toute liberté sur nos menus, notre carte de saison, notre cave à vins ou même nos plats à emporter.',
        q: 'Comment fonctionne le Coffret Sur Mesure ?',
      },
      {
        a: 'Oui : vous pouvez prolonger votre cadeau gastronomique en réservant une ou plusieurs nuits au Clos du Petit Saint Thomas (16 Grand Rue, La Garnache), nos deux gîtes de charme 4 étoiles situés à quelques pas du restaurant, avec sauna finlandais et bain nordique au feu de bois.',
        q: 'Peut-on associer un bon cadeau restaurant à une nuitée sur place en Vendée ?',
      },
    ],
    gallery: [
      {
        alt: 'Coffret Saint Thomas à 107 € — mise en bouche gastronomique du Petit Saint Thomas',
        caption: 'Coffret Saint Thomas (107 €) · Escapade gourmande pour 2',
        src: '/photos/offer/coffret-1.jpg',
      },
      {
        alt: 'Coffret Maraîchin à 147 € — plat de saison fait maison en Vendée',
        caption: 'Coffret Maraîchin (147 €) · Menu terroir & accords vins',
        src: '/photos/offer/coffret-2.jpg',
      },
      {
        alt: 'Coffret Découverte à 167 € — dessert gastronomique du Petit Saint Thomas',
        caption: 'Coffret Découverte (167 €) · 5 temps, Crémant & vins inclus',
        src: '/photos/offer/coffret-3.jpg',
      },
    ],
    heroAlt:
      'Bon cadeau gastronomique au restaurant Le Petit Saint Thomas à La Garnache en Vendée',
    heroImage: '/photos/offer/offer-6.jpg',
    metaDescription:
      'Offrez un bon cadeau ou coffret repas gastronomique en Vendée au Petit Saint Thomas (Bib Gourmand Michelin, La Garnache) : 107 €, 147 €, 167 € ou Sur Mesure, valable 1 an.',
    metaTitle:
      'Bon cadeau restaurant gastronomique en Vendée — Coffrets 107 €, 147 €, 167 €',
    path: '/bon-cadeau-restaurant-vendee',
    relatedLinks: [
      {
        description:
          'Choisissez votre coffret et réglez directement en ligne en quelques clics.',
        href: '/offer',
        title: 'Commander votre bon cadeau',
      },
      {
        description:
          'Consultez nos menus de saison (25 € à 63 €) et nos producteurs vendéens.',
        href: '/menu',
        title: 'La carte de saison',
      },
      {
        description:
          'Une table Bib Gourmand à 6 minutes de Challans et 30 min de Noirmoutier.',
        href: '/restaurant-gastronomique-challans',
        title: 'Restaurant gastronomique près de Challans',
      },
    ],
    sections: [
      {
        heading:
          'Pourquoi offrir une table Bib Gourmand Michelin & Maître Restaurateur en Vendée ?',
        paragraphs: [
          'Offrir un repas au Petit Saint Thomas, ce n’est pas offrir un simple bon impersonnel : c’est offrir un véritable moment de table dans une maison vendéenne tenue avec constance par David et Magali Bourmaud depuis 2001. Distingué Bib Gourmand au Guide Michelin et titulaire du titre officiel de Maître Restaurateur, le restaurant défend une cuisine 100 % fait-maison élaborée chaque matin à partir de produits frais locaux — poissons des criées des Sables-d’Olonne et de Saint-Gilles-Croix-de-Vie, huîtres fines claires de L’Époids, légumes biologiques de La Garnache et herbes rares de Challans.',
          'Pour un anniversaire, Noël, la fête des Mères, la fête des Pères, un départ à la retraite, un cadeau de mariage ou un remerciement professionnel, un coffret gastronomique tout compris évite toute mauvaise surprise au moment de l’addition : vos invités profitent librement de leur apéritif, de leur menu complet, de leurs accords vins sélectionnés par Magali et de leur boisson chaude, dans le calme de la salle, de la véranda lumineuse ou de la terrasse aux beaux jours.',
        ],
      },
      {
        bullets: [
          'Coffret Saint Thomas (107 € pour 2 personnes) : 2 kirs au Muscadet, 2 Menus Petit Saint Thomas (Entrée / Plat / Dessert), 4 verres de vin et 2 boissons chaudes. La porte d’entrée idéale dans la cuisine de saison de la maison.',
          'Coffret Maraîchin (147 € pour 2 personnes) : 2 apéritifs Maison, 2 Menus Maraîchin (Entrée / Plat / Dessert au choix parmi les créations signatures de saison), 4 verres de vin et 2 boissons chaudes.',
          'Coffret Découverte (167 € pour 2 personnes) : 2 coupes de Crémant, 2 Menus Découverte en cinq services (Entrée / Poisson / Viande / Fromage / Dessert), 4 verres de vin et 2 boissons chaudes. Notre grande parenthèse gastronomique.',
          'Coffret Sur Mesure (montant libre) : idéal pour un groupe, un couple habitué à la carte ou une famille souhaitant composer son propre repas.',
        ],
        heading: 'Quel coffret cadeau choisir selon l’occasion ?',
        paragraphs: [
          'Nos quatre formules ont été conçues pour répondre à chaque budget tout en offrant la même exigence de service et de cuisine. Chaque coffret inclut des boissons soigneusement choisies dans notre cave — riche de plus de 150 références françaises et vendéennes (dont les Fiefs Vendéens) — afin que l’expérience soit complète de l’apéritif au café.',
        ],
      },
      {
        heading:
          'Comment acheter, offrir et utiliser votre bon cadeau au Petit Saint Thomas ?',
        paragraphs: [
          'Deux solutions simples s’offrent à vous. En ligne depuis notre page Offrir, vous sélectionnez votre coffret, réglez de façon sécurisée par PayPal, Apple Pay ou carte bancaire et recevez dans les minutes qui suivent un bon cadeau prêt à imprimer dans votre boîte mail. Si vous habitez près de La Garnache, Challans, Saint-Jean-de-Monts ou Soullans, vous pouvez également passer directement au restaurant (25 rue de Lattre de Tassigny, 85710 La Garnache) aux heures d’ouverture pour régler sur place et repartir avec un bon papier imprimé.',
          'Le destinataire réserve ensuite sa table à la date de son choix dans l’année suivant l’achat — en ligne sur notre page Réservation ou par téléphone au 02 51 49 05 99 — en précisant simplement qu’il dispose d’un bon cadeau et en signalant toute allergie ou intolérance alimentaire afin que le chef adapte le menu.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Envie d’offrir plus qu’un dîner ? Associez un coffret gastronomique du Petit Saint Thomas à un séjour au Clos du Petit Saint Thomas, nos deux gîtes 4 étoiles du XVIIᵉ siècle situés à deux pas dans le bourg de La Garnache (patio clos de 150 m², sauna finlandais et bain nordique).',
      ctaLabel: 'Découvrir Le Clos du Petit Saint Thomas',
      heading:
        'Transformez votre bon cadeau en week-end gastronomique en Vendée',
      href: 'https://leclosdupetitsaintthomas.com/',
    },
    table: {
      caption:
        'Comparatif des coffrets et bons cadeaux du Petit Saint Thomas (pour 2 personnes, valables 1 an)',
      headers: ['Coffret', 'Prix TTC', 'Menu inclus', 'Boissons incluses'],
      rows: [
        [
          'Coffret Saint Thomas',
          '107 €',
          '2 Menus Petit Saint Thomas (Entrée / Plat / Dessert)',
          '2 kirs au Muscadet · 4 verres de vin · 2 boissons chaudes',
        ],
        [
          'Coffret Maraîchin',
          '147 €',
          '2 Menus Maraîchin (Entrée / Plat / Dessert au choix)',
          '2 apéritifs Maison · 4 verres de vin · 2 boissons chaudes',
        ],
        [
          'Coffret Découverte',
          '167 €',
          '2 Menus Découverte (Entrée / Poisson / Viande / Fromage / Dessert)',
          '2 coupes de Crémant · 4 verres de vin · 2 boissons chaudes',
        ],
        [
          'Coffret Sur Mesure',
          'Montant libre',
          'Crédit libre sur menus, à la carte et cave',
          'Au choix du destinataire sur place',
        ],
      ],
    },
    title: 'Bon cadeau & coffret restaurant gastronomique en Vendée',
  },
  'restaurant-gastronomique-challans': {
    breadcrumbName: 'Restaurant gastronomique Challans',
    ctaBody:
      'Réservez votre déjeuner d’affaires, votre dîner en amoureux ou votre repas de famille à 6 minutes de Challans — en ligne 24h/24 ou par téléphone au 02 51 49 05 99.',
    ctaHeading: 'Réserver votre table près de Challans',
    ctas: [
      {
        href: '/booking?type=restaurant',
        label: 'Réserver une table',
        primary: true,
      },
      {
        href: '/menu',
        label: 'Consulter la carte et les tarifs',
      },
      {
        href: '/offer',
        label: 'Offrir un bon cadeau (dès 107 €)',
      },
    ],
    directAnswer:
      'À 6 minutes au nord-est de Challans (25 rue de Lattre de Tassigny, 85710 La Garnache), Le Petit Saint Thomas est un restaurant gastronomique Bib Gourmand Michelin et Maître Restaurateur tenu par David et Magali Bourmaud depuis 2001. Cuisine 100 % fait-maison de produits vendéens, Menu Business à 25 € le midi (mercredi au vendredi), menus de 35 € à 63 €, ouvert du mercredi au samedi midi et soir ainsi que le dimanche midi.',
    directAnswerLabel: 'Réponse directe · 6 min de Challans',
    eyebrow: 'La Garnache · À 6 min de Challans · Bib Gourmand Michelin',
    faqHeading:
      'Questions fréquentes — Restaurant gastronomique près de Challans',
    faqs: [
      {
        a: 'Le Petit Saint Thomas se situe au 25 rue de Lattre de Tassigny à La Garnache (85710), à 6 minutes en voiture du centre de Challans par la D948 (direction Nantes / Machecoul), avec stationnement gratuit à proximité immédiate.',
        q: 'À quelle distance de Challans se trouve Le Petit Saint Thomas ?',
      },
      {
        a: 'Du mercredi au vendredi midi, notre Menu Business est proposé à 25 € (Entrée + Plat ou Plat + Dessert du Menu Petit Saint Thomas). Les menus complets démarrent à 35 € (Menu Petit Saint Thomas), 50 € (Menu Maraîchin), 60 € (Menu Découverte 5 services) et 63 € (Menu Terre Mer), avec un Menu Enfant à 17 € (moins de 10 ans).',
        q: 'Quels sont les tarifs des menus midi et soir ?',
      },
      {
        a: 'Le restaurant accueille ses convives du mercredi au samedi de 12h15 à 13h45 pour le déjeuner et de 19h30 à 21h00 pour le dîner, ainsi que le dimanche midi de 12h15 à 13h45. Fermé le dimanche soir, le lundi et le mardi.',
        q: 'Quels sont les horaires d’ouverture du Petit Saint Thomas ?',
      },
      {
        a: 'Oui, il est possible de privatiser tout ou partie du restaurant (salle, véranda ou terrasse) pour un repas d’affaires, un anniversaire ou une réunion de famille. Contactez-nous via notre page Réservation ou au 02 51 49 05 99.',
        q: 'Peut-on organiser un déjeuner professionnel ou privatiser une salle près de Challans ?',
      },
      {
        a: 'Oui. Signalez vos allergies, intolérances ou préférences végétariennes lors de la réservation : toute notre cuisine étant préparée maison à la minute à partir de produits bruts, le chef David Bourmaud adapte les plats avec plaisir.',
        q: 'Proposez-vous des adaptations végétariennes ou sans allergènes ?',
      },
    ],
    gallery: [
      {
        alt: 'La salle du restaurant gastronomique Le Petit Saint Thomas près de Challans',
        caption: 'La salle contemporaine et chaleureuse à La Garnache',
        src: '/photos/restaurant/carousel-room.jpg',
      },
      {
        alt: 'La véranda lumineuse du Petit Saint Thomas en Vendée',
        caption: 'La véranda baignée de lumière naturelle',
        src: '/photos/restaurant/carousel-veranda.jpg',
      },
      {
        alt: 'Plat gastronomique de saison préparé par David Bourmaud',
        caption: 'Produits bruts vendéens et cuisine 100 % fait-maison',
        src: '/photos/restaurant/gallery-4.jpg',
      },
    ],
    heroAlt:
      'Salle du restaurant gastronomique Le Petit Saint Thomas à La Garnache, à 6 minutes de Challans',
    heroImage: '/photos/restaurant/banner.jpg',
    metaDescription:
      'Vous cherchez un restaurant gastronomique près de Challans ? Le Petit Saint Thomas à La Garnache (6 min) : Bib Gourmand Michelin, Maître Restaurateur, menus de 25 € à 63 €.',
    metaTitle:
      'Restaurant gastronomique près de Challans — Le Petit Saint Thomas (La Garnache)',
    path: '/restaurant-gastronomique-challans',
    relatedLinks: [
      {
        description:
          'Lisez tous nos menus de saison, prix à la carte et producteurs locaux.',
        href: '/menu',
        title: 'Notre carte & menus de saison',
      },
      {
        description:
          'Plats gastronomiques en cocottes individuelles à retirer à La Garnache.',
        href: '/takeaway',
        title: 'Plats à emporter près de Challans',
      },
      {
        description:
          'Idée cadeau locale : coffrets tout compris à 107 €, 147 € et 167 €.',
        href: '/bon-cadeau-restaurant-vendee',
        title: 'Bons cadeaux restaurant en Vendée',
      },
    ],
    sections: [
      {
        heading:
          'Une table de référence du Pays de Challans et du Marais Breton depuis 2001',
        paragraphs: [
          'À seulement 6 minutes du cœur de Challans, dans le bourg historique de La Garnache, Le Petit Saint Thomas est devenu depuis plus de vingt-cinq ans l’adresse gastronomique incontournable du Nord-Ouest vendéen. Aux commandes depuis 2001, David Bourmaud en cuisine et Magali Bourmaud en salle et à la cave cultivent un équilibre rare : la rigueur technique d’une table distinguée au Guide Michelin (Bib Gourmand) alliée à un accueil sincère, accessible et sans ostentation.',
          'Contrairement aux tables standardisées, notre titre de Maître Restaurateur garantit une cuisine 100 % fait-maison élaborée sur place à partir de produits bruts et frais. Les légumes bio poussent à La Garnache même (Famille Abillard) et au Perrier (Valérie et Gérald Gaborit) ; les herbes rares viennent du P’tit Marché Esnov et du marché de Challans ; les poissons sauvages et Saint-Jacques arrivent des criées des Sables-d’Olonne et de Saint-Gilles-Croix-de-Vie ; les huîtres fines claires proviennent d’Aurélien Péaud à L’Époids.',
        ],
      },
      {
        bullets: [
          'Menu Business à 25 € (mercredi, jeudi, vendredi midi) : Entrée + Plat ou Plat + Dessert du Menu Petit Saint Thomas — pensé pour les déjeuners professionnels et escapades rapides près de Challans.',
          'Menu Petit Saint Thomas à 35 € : trois temps renouvelés selon le marché (par exemple œuf bio poché crème de cèpes au marsala, porchetta de cochon bio, baba rhum orange).',
          'Menu Maraîchin à 50 € : un hommage au terroir du Marais Breton et de la côte (Oreiller Belle Aurore ou Saint-Jacques snackées, sanglier de Sologne ou merlu beurre de corail, biscuit chocolat Valrhona ou finger coco).',
          'Menu Découverte (60 €, 5 services) & Menu Terre Mer (63 €, 3 temps d’exception autour de la Saint-Jacques et du pigeonneau) pour les grandes occasions.',
        ],
        heading:
          'Du déjeuner d’affaires à 25 € au dîner dégustation en 5 services',
        paragraphs: [
          'Que vous recherchiez un restaurant calme pour un déjeuner client autour de Challans, un dîner en tête-à-tête sous la véranda ou un repas dominical en famille (avec un vrai Menu Enfant fait maison à 17 €), la carte s’adapte à chaque rythme. Côté vins, Magali Bourmaud vous guide dans une cave vivante mêlant vignerons des Fiefs Vendéens, Loire, Rhône et découvertes de propriétaires.',
        ],
      },
      {
        heading:
          'Trois ambiances et une situation centrale entre terre et océan',
        paragraphs: [
          'Le Petit Saint Thomas dispose de trois espaces complémentaires : la salle principale à l’élégance contemporaine, la véranda lumineuse et la terrasse appréciée dès les beaux jours. Facilement accessible depuis Challans (6 min), Soullans (10 min), Saint-Jean-de-Monts (20 min), Saint-Gilles-Croix-de-Vie (25 min) et Machecoul (15 min), le restaurant dispose de stationnements gratuits à proximité immédiate et accepte la carte bancaire, les Chèques-Vacances et les cartes titres-restaurant (jusqu’à 25 € par table).',
        ],
      },
    ],
    sisterCallout: {
      body: 'Vous venez dîner au Petit Saint Thomas en famille ou entre amis ? Dormez à deux pas au Clos du Petit Saint Thomas (16 Grand Rue, La Garnache) : deux bâtisses du XVIIᵉ siècle classées 4 étoiles (7, 12 ou 19 personnes), patio clos de 150 m², sauna finlandais et bain nordique.',
      ctaLabel: 'Voir nos gîtes 4★ à La Garnache',
      heading:
        'Prolongez votre dîner par une nuit au Clos du Petit Saint Thomas',
      href: 'https://leclosdupetitsaintthomas.com/',
    },
    table: {
      caption:
        'Repères pratiques : menus, tarifs et temps de trajet jusqu’au Petit Saint Thomas (La Garnache)',
      headers: ['Formule / Trajet', 'Tarif ou durée', 'Détails'],
      rows: [
        [
          'Menu Business',
          '25,00 €',
          'Mercredi à vendredi midi (Entrée + Plat ou Plat + Dessert)',
        ],
        [
          'Menu Petit Saint Thomas',
          '35,00 €',
          'Entrée, plat et dessert de saison 100 % fait-maison',
        ],
        [
          'Menu Maraîchin',
          '50,00 €',
          'Entrée, plat et dessert au choix (option fromages +8 € / fion +7 €)',
        ],
        [
          'Menu Découverte / Terre Mer',
          '60,00 € / 63,00 €',
          '5 services ou parcours Terre & Mer (ensemble de la table)',
        ],
        [
          'Menu Enfant (-10 ans)',
          '17,00 €',
          'Bœuf français ou poisson + dessert maison',
        ],
        [
          'Depuis Challans / Soullans / Machecoul',
          '6 min / 10 min / 15 min',
          '25 rue de Lattre de Tassigny, 85710 La Garnache · Parking gratuit',
        ],
      ],
    },
    title: 'Restaurant gastronomique près de Challans, en Vendée',
  },
  'restaurant-gastronomique-noirmoutier-nantes': {
    breadcrumbName: 'Restaurant entre Nantes et Noirmoutier',
    ctaBody:
      'Faites une halte gastronomique à mi-chemin entre Nantes, le Marais Breton, Saint-Jean-de-Monts et l’île de Noirmoutier. Réservation en ligne ou au +33 2 51 49 05 99.',
    ctaHeading: 'Planifier votre halte gastronomique en Vendée',
    ctas: [
      {
        href: '/booking?type=restaurant',
        label: 'Réserver une table',
        primary: true,
      },
      {
        href: '/menu',
        label: 'Voir la carte de saison',
      },
      {
        href: '/restaurant-gastronomique-challans',
        label: 'Accès depuis Challans & le Marais',
      },
    ],
    directAnswer:
      'Situé à La Garnache sur l’axe direct reliant Nantes (45 min) à l’île de Noirmoutier et au Passage du Gois (30 min), ainsi qu’à 20 min de Saint-Jean-de-Monts et 25 min de Saint-Gilles-Croix-de-Vie, Le Petit Saint Thomas offre une halte gastronomique Bib Gourmand Michelin et Maître Restaurateur. Menus 100 % fait-maison de 25 € à 63 €, produits des criées vendéennes et du Marais Breton.',
    directAnswerLabel: 'L’étape gastronomique Nantes ↔ Noirmoutier',
    eyebrow: 'Entre Nantes (45 min) & Noirmoutier (30 min) · Marais Breton',
    faqHeading:
      'Questions fréquentes — Halte gastronomique entre Nantes, Noirmoutier et la côte',
    faqs: [
      {
        a: 'La Garnache se trouve directement sur la route départementale entre Nantes (45 min depuis le centre ou l’aéroport Nantes Atlantique) et l’île de Noirmoutier / le Passage du Gois (30 min), à 6 min de Challans et 20 min des plages de Saint-Jean-de-Monts.',
        q: 'Le Petit Saint Thomas est-il facile d’accès sur la route de Noirmoutier depuis Nantes ?',
      },
      {
        a: 'Oui. Notre cuisine met à l’honneur les poissons et coquillages des criées des Sables-d’Olonne et de Saint-Gilles-Croix-de-Vie, les huîtres fines claires de L’Époids (face à Noirmoutier) et les légumes bio du Marais Breton et de La Garnache.',
        q: 'Trouve-t-on des poissons, Saint-Jacques et produits de la côte vendéenne à la carte ?',
      },
      {
        a: 'Le Petit Saint Thomas offre un rapport qualité-prix reconnu Bib Gourmand Michelin (menus de 35 € à 63 €, déjeuner Business à 25 € en semaine), loin des tarifs des tables multi-étoilées de la côte tout en garantissant un 100 % fait-maison Maître Restaurateur.',
        q: 'Comment Le Petit Saint Thomas se situe-t-il face aux tables étoilées de Noirmoutier ?',
      },
      {
        a: 'Oui, toute l’équipe accueille régulièrement des voyageurs internationaux, britanniques et européens en séjour sur la côte vendéenne ; le site et nos menus en ligne sont disponibles en français et en anglais.',
        q: 'L’équipe accueille-t-elle les visiteurs anglophones et internationaux ?',
      },
    ],
    gallery: [
      {
        alt: 'Terrasse du Petit Saint Thomas sur la route de Noirmoutier en Vendée',
        caption:
          'La terrasse aux beaux jours, au calme du bourg de La Garnache',
        src: '/photos/restaurant/carousel-terrace.jpg',
      },
      {
        alt: 'David et Magali Bourmaud, propriétaires du Petit Saint Thomas depuis 2001',
        caption: 'David & Magali Bourmaud, artisans du goût depuis 2001',
        src: '/photos/about/david-magali.jpg',
      },
      {
        alt: 'Cave à vins et sélection des Fiefs Vendéens au Petit Saint Thomas',
        caption:
          'Vins de Loire, Fiefs Vendéens et belles appellations françaises',
        src: '/photos/restaurant/gallery-3.jpg',
      },
    ],
    heroAlt:
      'Cuisine gastronomique vendéenne au Petit Saint Thomas entre Nantes et Noirmoutier',
    heroImage: '/photos/restaurant/gallery-1.jpg',
    metaDescription:
      'Halte gastronomique Bib Gourmand Michelin entre Nantes (45 min), le Marais Breton, Saint-Jean-de-Monts (20 min) et Noirmoutier (30 min). Cuisine 100 % fait-maison à La Garnache.',
    metaTitle:
      'Restaurant gastronomique entre Nantes, Noirmoutier et le Marais Breton',
    path: '/restaurant-gastronomique-noirmoutier-nantes',
    relatedLinks: [
      {
        description:
          'Menus de saison, poissons de criée et producteurs locaux en détail.',
        href: '/menu',
        title: 'Découvrir la carte de saison',
      },
      {
        description:
          'Notre maison à 6 minutes de Challans pour vos déjeuners et dîners.',
        href: '/restaurant-gastronomique-challans',
        title: 'Restaurant gastronomique près de Challans',
      },
      {
        description:
          'Associez la table Bib Gourmand à nos gîtes 4★ à La Garnache.',
        href: '/about',
        title: 'L’histoire de David & Magali Bourmaud',
      },
    ],
    sections: [
      {
        heading:
          'Une halte gastronomique authentique sur la route de l’île de Noirmoutier et des plages',
        paragraphs: [
          'Entre la métropole nantaise et les plages de l’Atlantique, le rétro-littoral du Nord-Ouest vendéen recèle une table à part. Installé à La Garnache — à 45 minutes de Nantes, 30 minutes du Passage du Gois et de l’île de Noirmoutier, 20 minutes de Saint-Jean-de-Monts et 25 minutes de Saint-Gilles-Croix-de-Vie — Le Petit Saint Thomas permet de savourer une vraie gastronomie vendéenne loin de l’agitation estivale du bord de mer.',
          'Pour les voyageurs qui souhaitent découvrir le meilleur rapport qualité-prix du Guide Michelin en Vendée sans réserver des mois à l’avance ni payer l’addition d’un 3 étoiles, la table de David et Magali Bourmaud offre depuis 2001 une cuisine de saison précise, généreuse et profondément ancrée dans son territoire.',
        ],
      },
      {
        bullets: [
          'Océan & criées vendéennes : merlu, Saint-Jacques snackées, crustacés et poissons sauvages sélectionnés aux criées des Sables-d’Olonne et de Saint-Gilles-Croix-de-Vie, huîtres fines claires d’Aurélien Péaud à L’Époids.',
          'Marais Breton & bocage : légumes biologiques cultivés à La Garnache (Famille Abillard), fruits et légumes du Perrier (Valérie & Gérald Gaborit), herbes rares de Challans (Le P’tit Marché Esnov), Filières Biodiversité Maraîchine.',
          'Spécialités revisitées : « Fion » à la mizotte fondue au cumin, bousât maraîchin au caramel au beurre salé, accords avec les vins AOP Fiefs Vendéens et de la vallée de la Loire.',
        ],
        heading: 'La Vendée maritime et maraîchine dans chaque assiette',
        paragraphs: [
          'Le terroir qui entoure La Garnache est l’un des plus riches de la façade atlantique : d’un côté le Marais Breton Vendéen, ses marais salants et ses prairies humides ; de l’autre les ports de pêche côtière et le bocage. La carte du Petit Saint Thomas réunit ces deux mondes dans des assiettes lisibles, où les cuissons justes et les jus réduits maison priment sur l’esbroufe.',
        ],
      },
      {
        heading:
          'Organiser votre journée : Marais Breton, Passage du Gois, Noirmoutier ou Nantes',
        paragraphs: [
          'De nombreux convives font du Petit Saint Thomas le temps fort de leur escapade : traversée matinale du Passage du Gois à marée basse, déjeuner gastronomique à La Garnache (service de 12h15 à 13h45 du mercredi au dimanche), puis balade dans les bourrines du Marais Breton ou retour vers Nantes en fin de journée. Le soir (mercredi au samedi, 19h30–21h00), le calme du bourg se prête à un dîner prolongé — avec la possibilité de dormir sur place au Clos du Petit Saint Thomas.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Faites de votre escale entre Nantes et Noirmoutier un vrai week-end : Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache) vous accueille à quelques pas du restaurant dans deux gîtes 4 étoiles (7, 12 ou 19 personnes) avec sauna finlandais, bain nordique et patio clos de 150 m².',
      ctaLabel: 'Découvrir Le Clos du Petit Saint Thomas',
      heading:
        'Dormez à quelques pas du restaurant entre côte et Marais Breton',
      href: 'https://leclosdupetitsaintthomas.com/',
    },
    table: {
      caption:
        'Temps de trajet vers Le Petit Saint Thomas (La Garnache) depuis les grands pôles de Vendée et Loire-Atlantique',
      headers: ['Point de départ', 'Temps de route', 'Idée de combinaison'],
      rows: [
        [
          'Challans',
          '6 min',
          'Déjeuner Business (25 €) ou dîner gastronomique',
        ],
        [
          'Saint-Jean-de-Monts & plages',
          '20 min',
          'Dîner au calme après la plage ou le golf',
        ],
        [
          'Saint-Gilles-Croix-de-Vie',
          '25 min',
          'Port de pêche + cuisine des criées vendéennes',
        ],
        [
          'Passage du Gois & Île de Noirmoutier',
          '30 min',
          'Marée basse le matin, table Bib Gourmand à La Garnache',
        ],
        [
          'Nantes & Aéroport Nantes Atlantique',
          '45 min',
          'Escapade week-end gastronomique + nuit au Clos',
        ],
        [
          'Puy du Fou & Les Sables-d’Olonne',
          '1 h',
          'Étape gourmande lors d’un séjour vendéen',
        ],
      ],
    },
    title:
      'Restaurant gastronomique entre Nantes, Noirmoutier et le Marais Breton',
  },
  'traiteur-mariage-vendee': {
    breadcrumbName: 'Traiteur mariage & entreprises Vendée',
    ctaBody:
      'Mariage en Vendée ou Loire-Atlantique, anniversaire de famille ou séminaire d’entreprise : échangez directement avec Magali et David Bourmaud pour composer un devis 100 % sur mesure.',
    ctaHeading: 'Demander un devis traiteur sur mesure',
    ctas: [
      {
        href: '/booking?type=catering',
        label: 'Demander un devis traiteur',
        primary: true,
      },
      {
        href: '/catering',
        label: 'Voir toutes nos prestations traiteur',
      },
      {
        href: '/takeaway',
        label: 'Découvrir nos plats à emporter',
      },
    ],
    directAnswer:
      'Traiteur gastronomique haut de gamme basé à La Garnache (Vendée), Le Petit Saint Thomas conçoit des réceptions 100 % sur mesure en Vendée (85) et Loire-Atlantique (44) : mariages complets (vin d’honneur, ateliers culinaires, dîner servi à l’assiette, boissons, coordination et retour de noces), événements privés et réceptions d’entreprise du petit déjeuner au dîner de gala, avec la même cuisine 100 % fait-maison que notre table Bib Gourmand Michelin.',
    directAnswerLabel: 'Traiteur Vendée & Loire-Atlantique',
    eyebrow: 'Traiteur mariage · Particuliers · Entreprises · 85 & 44',
    faqHeading:
      'Questions fréquentes — Traiteur mariage et entreprises en Vendée',
    faqs: [
      {
        a: 'Nous intervenons dans toute la Vendée (Challans, Noirmoutier, Saint-Jean-de-Monts, Saint-Gilles-Croix-de-Vie, Les Sables-d’Olonne, La Roche-sur-Yon, Montaigu, bocage vendéen) ainsi qu’en Loire-Atlantique (Nantes, Pornic, Pays de Retz, vignoble nantais).',
        q: 'Dans quelles zones intervenez-vous en tant que traiteur ?',
      },
      {
        a: 'Oui. Chaque réception de mariage est construite de A à Z avec vous : pièces cocktails et ateliers vivants (découpe de jambon, huîtres de Vendée, planchas), dîner gastronomique servi à l’assiette, sélection de vins et champagnes, service en salle, coordination du jour J et brunch ou retour de noces le lendemain.',
        q: 'Prenez-vous en charge l’ensemble du mariage, du vin d’honneur au retour de noces ?',
      },
      {
        a: 'Absolument. Nous accompagnons les entreprises vendéennes et nantaises pour leurs séminaires, comités de direction, inaugurations, vœux et dîners de gala — du petit déjeuner maison aux pauses gourmandes, cocktails déjeunatoires et repas assis.',
        q: 'Proposez-vous des prestations traiteur pour les entreprises et séminaires en Vendée ?',
      },
      {
        a: 'Nos prestations sont 100 % sur mesure (pas de catalogue figé) afin d’adapter les mets, les produits de saison et le rythme du service à votre lieu et à votre budget. Contactez-nous dès que votre date et votre lieu sont fixés — idéalement 9 à 18 mois à l’avance pour les mariages d’été.',
        q: 'Combien de temps à l’avance faut-il réserver et comment obtenir un devis ?',
      },
      {
        a: 'Oui : pour un mariage en petit comité, une réunion de famille ou un séminaire de direction jusqu’à 19 couchages (et 30 convives à table), vous pouvez privatiser notre propriété partenaire Le Clos du Petit Saint Thomas à La Garnache avec service traiteur sur place.',
        q: 'Disposez-vous également d’un lieu privatisable pour un petit mariage ou un séminaire ?',
      },
    ],
    gallery: [
      {
        alt: 'Buffet et réception de mariage préparés par Le Petit Saint Thomas traiteur en Vendée',
        caption: 'Vin d’honneur, ateliers culinaires et service de réception',
        src: '/photos/catering/mariage-bougeard-471.jpg',
      },
      {
        alt: 'Table de mariage dressée en Vendée par le traiteur Le Petit Saint Thomas',
        caption:
          'Repas gastronomique servi à l’assiette sur votre lieu de réception',
        src: '/photos/catering/wedding-table.jpg',
      },
      {
        alt: 'Assiette gastronomique de réception préparée maison par David Bourmaud',
        caption: 'Exigence Maître Restaurateur et produits locaux de saison',
        src: '/photos/catering/gallery-3.jpg',
      },
    ],
    heroAlt:
      'Traiteur mariage haut de gamme Le Petit Saint Thomas en Vendée et Loire-Atlantique',
    heroImage: '/photos/catering/footer.jpg',
    metaDescription:
      'Traiteur gastronomique haut de gamme pour mariage, réception privée et séminaire d’entreprise en Vendée et Loire-Atlantique. Cuisine 100 % fait-maison par Le Petit Saint Thomas.',
    metaTitle:
      'Traiteur mariage & entreprises en Vendée et Loire-Atlantique — Le Petit Saint Thomas',
    path: '/traiteur-mariage-vendee',
    relatedLinks: [
      {
        description:
          'Découvrez nos prestations mariage, particuliers, entreprises et témoignages.',
        href: '/catering',
        title: 'Nos prestations traiteur',
      },
      {
        description:
          'Envoyez-nous la date, le lieu et le nombre d’invités pour un devis personnalisé.',
        href: '/booking?type=catering',
        title: 'Formulaire de devis traiteur',
      },
      {
        description:
          'Pour vos dîners en petit comité : cocottes individuelles fait-maison.',
        href: '/takeaway',
        title: 'Plats gastronomiques à emporter',
      },
    ],
    sections: [
      {
        heading:
          'La signature d’un restaurant gastronomique Bib Gourmand au service de votre mariage',
        paragraphs: [
          'Choisir Le Petit Saint Thomas comme traiteur mariage en Vendée ou en Loire-Atlantique, c’est offrir à vos invités le niveau culinaire d’un restaurant gastronomique Bib Gourmand Michelin et Maître Restaurateur — loin des réceptions industrielles. Depuis plus de vingt-cinq ans, le chef David Bourmaud, Magali Bourmaud et leur brigade cuisinent chaque pièce cocktail, chaque sauce et chaque dessert à partir de produits frais et locaux, sélectionnés auprès des producteurs vendéens et des criées atlantiques.',
          'Référencé sur Mariages.net et recommandé par les domaines et wedding planners de la région, notre service traiteur repose sur une écoute attentive : aucun menu imposé, mais une création sur mesure qui reflète votre histoire, la saison de votre mariage et la configuration de votre domaine, château, grange ou jardin.',
        ],
      },
      {
        bullets: [
          'Vin d’honneur & ateliers culinaires : bouchées fines fait-maison, ateliers de découpe, bars à huîtres de Vendée, accords vins, Crémant ou Champagne.',
          'Repas de mariage gastronomique : service fluide à l’assiette, cuissons maîtrisées sur place, menus enfants dédiés et prise en charge attentive des allergies et régimes spéciaux.',
          'Organisation, coordination & retour de noces : conseils sur le déroulé, sélection des boissons issues de notre cave, et brunch ou cocottes conviviales pour prolonger la fête le lendemain.',
        ],
        heading:
          'Un accompagnement complet, du premier rendez-vous au retour de noces',
        paragraphs: [
          'Un mariage réussi tient autant à la justesse de l’assiette qu’à la fluidité humaine du service. Magali Bourmaud vous accompagne en amont dans le choix des accords mets-vins, la mise en place de la salle et le minutage avec vos autres prestataires afin que vous profitiez sereinement de chaque instant avec vos proches.',
        ],
      },
      {
        heading:
          'Réceptions d’entreprise, séminaires & célébrations privées en Vendée et Loire-Atlantique',
        paragraphs: [
          'Au-delà des mariages, notre équipe intervient toute l’année pour les professionnels : petits déjeuners d’accueil, pauses café artisanales, cocktails déjeunatoires, déjeuners d’affaires, inaugurations et dîners de gala en Vendée et sur le bassin nantais. Pour les particuliers (anniversaires, baptêmes, cousinades, noces d’or), nous adaptons le format à votre lieu — du service complet avec équipe en salle aux cocottes gastronomiques prêtes à réchauffer.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Vous cherchez un lieu de charme clé en main pour un petit mariage, une cousinade ou un séminaire d’entreprise en Vendée ? Privatisez Le Clos du Petit Saint Thomas à La Garnache (jusqu’à 19 couchages, salle à manger 30 convives, patio clos de 150 m²) avec notre service traiteur sur place.',
      ctaLabel: 'Découvrir la privatisation au Clos',
      heading: 'Un lieu privatisable + traiteur gastronomique sur place',
      href: 'https://leclosdupetitsaintthomas.com/services',
    },
    table: {
      caption:
        'Panorama des prestations traiteur du Petit Saint Thomas en Vendée (85) et Loire-Atlantique (44)',
      headers: ['Type d’événement', 'Formats proposés', 'Zone d’intervention'],
      rows: [
        [
          'Mariages sur mesure',
          'Vin d’honneur, ateliers, dîner à l’assiette, vins, coordination, retour de noces',
          'Vendée (85) & Loire-Atlantique (44)',
        ],
        [
          'Entreprises & séminaires',
          'Petits déjeuners, cocktails déjeunatoires, repas assis, soirées & galas',
          'Challans, La Roche-sur-Yon, Côte vendéenne, Nantes',
        ],
        [
          'Événements privés',
          'Anniversaires, baptêmes, repas de famille sur le lieu de votre choix',
          'Nord-Ouest Vendée, Marais Breton & alentours',
        ],
        [
          'Plats à emporter & Le Clos',
          'Cocottes individuelles (15 €–26 €) ou repas livrés au Clos du Petit Saint Thomas',
          'Retrait à La Garnache ou livraison directe au Clos',
        ],
      ],
    },
    title: 'Traiteur mariage & réceptions en Vendée et Loire-Atlantique',
  },
  'sejour-gastronomique-vendee': {
    breadcrumbName: 'Séjour gastronomique en Vendée',
    ctaBody:
      'Composez votre week-end gastronomique en Vendée directement avec David et Magali Bourmaud : réservez votre table au Petit Saint Thomas (ou un coffret cadeau) et choisissez votre maison au Clos du Petit Saint Thomas à quelques pas.',
    ctaHeading: 'Réserver votre séjour gastronomique à La Garnache',
    ctas: [
      {
        href: '/booking',
        label: 'Réserver une table',
        primary: true,
      },
      {
        external: true,
        href: 'https://leclosdupetitsaintthomas.com/book',
        label: 'Réserver votre séjour au Clos',
      },
      {
        href: '/offer',
        label: 'Offrir un coffret cadeau',
      },
    ],
    directAnswer:
      'À La Garnache (Nord-Ouest Vendée, à 6 min de Challans et 30 min de Noirmoutier), Le Petit Saint Thomas (Bib Gourmand Michelin & Maître Restaurateur) et Le Clos du Petit Saint Thomas (deux maisons de bourg du XVIIᵉ siècle classées 4 étoiles, 7, 12 ou 19 couchages, patio clos de 150 m², sauna finlandais et bain nordique au feu de bois) forment le seul duo vendéen réunissant table Michelin et grand gîte de charme avec chef/traiteur sur place, à quelques pas l’un de l’autre.',
    directAnswerLabel: 'L’essentiel · Table Michelin + Gîte 4★ en Vendée',
    eyebrow: 'Table Bib Gourmand + Gîtes 4★ à pied · La Garnache, Vendée',
    faqHeading:
      'Questions fréquentes — Week-end & séjour gastronomique en Vendée',
    faqs: [
      {
        a: 'Le Petit Saint Thomas (25 rue de Lattre de Tassigny) et Le Clos du Petit Saint Thomas (16 Grand Rue) se situent dans le même bourg historique de La Garnache, à quelques pas l’un de l’autre. Vous rejoignez votre dîner gastronomique et rentrez dormir à pied, sans reprendre la voiture après les accords mets et vins.',
        q: 'À quelle distance du restaurant se trouve l’hébergement Le Clos du Petit Saint Thomas ?',
      },
      {
        a: 'Oui. C’est la singularité de notre maison : vous pouvez dîner en salle au Petit Saint Thomas (mercredi au samedi midi et soir, dimanche midi ; menus de 25 € à 63 €) ET commander pour le reste du séjour nos petits déjeuners maison (12 € ou 19 €), apéritifs et huîtres vendéennes (36 €), cocottes mijotées (20 € à 75 €), plancha bio (120 €) ou prestations traiteur sur mesure livrées directement dans le patio ou la salle à manger du Clos.',
        q: 'Peut-on profiter d’un chef ou de repas gastronomiques livrés directement dans le gîte ?',
      },
      {
        a: 'Contrairement à un hôtel classique ou à un grand château où vous réservez des chambres séparées, Le Clos vous offre la privatisation d’une véritable maison de charme du XVIIᵉ siècle au cœur du bourg : L’Atelier d’Artistes jusqu’à 7 personnes (2 chambres, bain nordique au feu de bois), La Villa Arty jusqu’à 12 personnes (4 chambres, sauna finlandais, salle à manger 30 couverts) ou le Clos entier jusqu’à 19 personnes (6 chambres, 7 salles de bain, patio clos de 150 m²).',
        q: 'En quoi un séjour au Petit Saint Thomas diffère-t-il d’un hôtel-restaurant gastronomique classique en Vendée ?',
      },
      {
        a: 'Oui : vous pouvez associer un coffret cadeau du restaurant (Saint Thomas 107 €, Maraîchin 147 €, Découverte 5 services 167 € ou Sur Mesure, valables 1 an) à une ou plusieurs nuitées au Clos du Petit Saint Thomas pour un anniversaire, un mariage, Noël ou une escapade entre amis.',
        q: 'Peut-on offrir un week-end gastronomique complet avec restaurant et hébergement ?',
      },
      {
        a: 'La Garnache est idéalement placée pour rayonner en Nord-Ouest Vendée : 6 min de Challans, 10 min de Sallertaine, 20 min des plages de Saint-Jean-de-Monts, 25 min de Saint-Gilles-Croix-de-Vie, 30 min de l’île de Noirmoutier et du Passage du Gois, 45 min de Nantes et 1 h du Puy du Fou.',
        q: 'Quelles excursions associer à un week-end gastronomique à La Garnache ?',
      },
      {
        a: 'Réservez votre table en ligne sur lepetitsaintthomas.com/booking (ou au 02 51 49 05 99) et vérifiez les disponibilités des gîtes sur leclosdupetitsaintthomas.com/book. Pour un groupe, un séminaire ou un programme sur mesure avec repas livrés, notre équipe familiale coordonne tout en un seul échange.',
        q: 'Comment réserver ensemble la table au Petit Saint Thomas et le séjour au Clos ?',
      },
    ],
    gallery: [
      {
        alt: 'Assiette gastronomique de saison servie au Petit Saint Thomas à La Garnache',
        caption:
          'Menu Découverte 5 services (60 €) ou Terre Mer (63 €) à table',
        src: '/photos/restaurant/dish.jpg',
      },
      {
        alt: 'Le Clos du Petit Saint Thomas, deux maisons du XVIIe siècle à quelques pas du restaurant',
        caption: 'Le Clos 4★ à pied du restaurant : 7, 12 ou 19 couchages',
        src: '/photos/home/housing-card.jpg',
      },
      {
        alt: 'David et Magali Bourmaud, restaurateurs et hôtes à La Garnache depuis 2001',
        caption: 'L’accueil familial de David & Magali Bourmaud depuis 2001',
        src: '/photos/home/david-magali.jpg',
      },
    ],
    heroAlt:
      'Séjour gastronomique en Vendée : table Bib Gourmand Le Petit Saint Thomas et gîtes 4 étoiles Le Clos à La Garnache',
    heroImage: '/photos/restaurant/carousel-veranda.jpg',
    metaDescription:
      'Week-end gastronomique en Vendée : table Bib Gourmand Michelin Le Petit Saint Thomas + gîtes 4★ Le Clos (7 à 19 pers., sauna, bain nordique, patio 150 m²) à pied à La Garnache.',
    metaTitle:
      'Séjour gastronomique en Vendée : restaurant Michelin & gîte 4★ — Le Petit Saint Thomas',
    path: '/sejour-gastronomique-vendee',
    relatedLinks: [
      {
        description:
          'Consultez tous nos menus de saison (25 € à 63 €) et notre carte 100 % fait-maison.',
        href: '/menu',
        title: 'La carte & les menus',
      },
      {
        description:
          'Coffrets cadeaux gastronomiques pour 2 personnes à 107 €, 147 €, 167 € ou Sur Mesure.',
        href: '/bon-cadeau-restaurant-vendee',
        title: 'Offrir un bon cadeau',
      },
      {
        description:
          'Notre brigade traiteur cuisine aussi pour vos mariages, cousinades et séminaires en Vendée.',
        href: '/traiteur-mariage-vendee',
        title: 'Traiteur mariage & réceptions',
      },
    ],
    sections: [
      {
        heading:
          'Une alternative intime et privative aux hôtels gastronomiques de Vendée',
        paragraphs: [
          'En Vendée, rares sont les adresses qui permettent de vivre une véritable expérience gastronomique distinguée au Guide Michelin sans reprendre la route après le dîner. À La Garnache, David et Magali Bourmaud — aux commandes du Petit Saint Thomas depuis 2001, distingué Bib Gourmand Michelin et Maître Restaurateur — ont imaginé un concept unique dans le département : associer leur table 100 % fait-maison à deux maisons de bourg du XVIIᵉ siècle rénovées par des architectes, classées Meublé de Tourisme 4 étoiles, situées à quelques pas seulement.',
          'Plutôt que des chambres d’hôtel anonymes dans un grand complexe touristique, Le Clos du Petit Saint Thomas vous ouvre un refuge entier, chaleureux et architectural, autour d’un patio clos et paysager de 150 m² sans aucun vis-à-vis. Que vous voyagiez en couple avec des amis, en famille élargie ou en comité de direction (7 couchages dans L’Atelier d’Artistes, 12 dans La Villa Arty ou jusqu’à 19 en réunissant les deux bâtisses), vous profitez d’une maison rien que pour vous et de la signature culinaire du chef du petit déjeuner au dîner.',
        ],
      },
      {
        bullets: [
          'Dîner au restaurant à pied : rejoignez le 25 rue de Lattre de Tassigny depuis le 16 Grand Rue sans voiture, et laissez-vous guider par la cave de Magali Bourmaud.',
          'Cuisine 100 % fait-maison de saison : criées vendéennes (Les Sables-d’Olonne, Saint-Gilles-Croix-de-Vie), huîtres de L’Époids, maraîchers bio de La Garnache et du Marais Breton.',
          'Six menus clairs : Business 25 € (mer–ven midi), Petit Saint Thomas 35 €, Maraîchin 50 €, Découverte 5 services 60 €, Terre Mer 63 € et Enfant 17 €.',
          'Zéro contrainte culinaire au gîte : paniers petit déjeuner maison (12 € / 19 €) déposés le matin, planches et huîtres vendéennes (36 €), cocottes mijotées (20 € à 75 €) et plancha bio prête à griller (120 €).',
        ],
        heading:
          'Restaurant Michelin le soir, gîte avec chef et traiteur sur place le lendemain',
        paragraphs: [
          'Ce qui rend le duo Petit Saint Thomas + Le Clos véritablement inimitable en Vendée, c’est la fluidité entre la table gastronomique et la vie dans le gîte. Un soir, vous vous installez sous la verrière lumineuse du restaurant pour déguster un Menu Découverte en cinq services ou un Menu Terre Mer ; le lendemain midi ou soir, vous prolongez le plaisir en chaussons autour de la table de 30 couverts de La Villa Arty ou sur le brasero du patio avec nos cocottes, nos huîtres ouvertes et nos desserts maison préparés dans nos cuisines.',
          'Pour un anniversaire, une cousinade ou un séminaire résidentiel, nous organisons également sur place une dégustation de vins privée avec Sarah (dès 30 €/pers., 2 à 18 convives), un massage énergétique aux huiles bio avec Laurence (65 € l’heure) ou une séance de Pilates et coaching sportif avec Layla (40 € solo / 55 € en groupe).',
        ],
      },
      {
        heading:
          'Bien-être nordique et escapades entre Noirmoutier, plages et Puy du Fou',
        paragraphs: [
          'Un week-end gastronomique réussi se savoure aussi entre les repas. Au Clos, l’après-midi se partage entre le sauna finlandais 4 places aménagé dans l’ancien four à pain de La Villa Arty et le bain nordique chauffé au feu de bois (4 à 6 places) installé sous le sureau du patio clos de 150 m². Le contraste entre la chaleur du bois, la sérénité des vieilles pierres du XVIIᵉ siècle et les embruns de la côte vendéenne crée une parenthèse hors du temps toute l’année — y compris en automne et en hiver.',
          'Côté découvertes, La Garnache occupe un carrefour privilégié du Nord-Ouest vendéen : Challans est à 6 min, le village d’artisans de Sallertaine à 10 min, les plages de Saint-Jean-de-Monts à 20 min, Saint-Gilles-Croix-de-Vie à 25 min, le Passage du Gois et l’île de Noirmoutier à 30 min, Nantes et son aéroport à 45 min, et le Puy du Fou à 1 h. Vous alternez ainsi iodé, patrimoine et grande cuisine dans un rayon court, sans jamais subir l’agitation des stations balnéaires.',
        ],
      },
      {
        heading:
          'Comment composer votre week-end gastronomique ou votre coffret sur mesure ?',
        paragraphs: [
          'Le restaurant est ouvert du mercredi au samedi midi (12h15–13h45) et soir (19h30–21h00), ainsi que le dimanche midi (12h15–13h45) — fermé lundi et mardi. Pour profiter pleinement de la table durant votre séjour au Clos, nous recommandons un séjour du vendredi au dimanche (ou du mercredi au vendredi hors saison) et de réserver votre table en même temps que votre hébergement.',
          'Vous souhaitez offrir ce séjour ou privatiser l’ensemble pour un événement familial ou un comité de direction ? Contactez directement notre équipe au 02 51 49 05 99 : nous coordonnons votre table, votre maison au Clos, vos paniers petits déjeuners et vos repas livrés en une seule organisation simple et personnalisée.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Découvrez en détail le volet hébergement de votre escapade gastronomique sur le site du Clos du Petit Saint Thomas : plans des maisons (7, 12 ou 19 couchages), sauna finlandais, bain nordique au feu de bois et carte complète des repas livrés.',
      ctaLabel: 'Voir le séjour côté Le Clos (4★)',
      heading:
        'Explorer le séjour gastronomique côté Le Clos du Petit Saint Thomas',
      href: 'https://leclosdupetitsaintthomas.com/sejour-gastronomique-vendee',
    },
    table: {
      caption:
        'Exemple d’un week-end gastronomique et bien-être à La Garnache (table + hébergement 4★)',
      headers: ['Temps fort', 'Expérience proposée', 'Repères pratiques'],
      rows: [
        [
          'Vendredi après-midi',
          'Arrivée au Clos (15h00), installation, bain nordique au feu de bois & sauna finlandais',
          '16 Grand Rue · 7, 12 ou 19 pers. · Patio clos 150 m²',
        ],
        [
          'Vendredi soir',
          'Apéritif & huîtres vendéennes (36 €) ou cocotte mijotée (75 €) livrés directement au Clos',
          'Commandé avant 12h la veille · Zéro cuisine à faire',
        ],
        [
          'Samedi matin & journée',
          'Panier petit déjeuner maison (12 €/19 €), excursion à Noirmoutier (30 min) ou plages (20 min)',
          'Livré au Clos à 8h, 9h ou 10h · Retour au calme au patio',
        ],
        [
          'Samedi soir',
          'Dîner gastronomique à pied au Petit Saint Thomas (Menu Maraîchin 50 €, Découverte 60 € ou Terre Mer 63 €)',
          '25 rue de Lattre de Tassigny · 19h30–21h00 · Retour à pied',
        ],
        [
          'Dimanche matin & midi',
          'Dégustation de vins privée (dès 30 €), massage (65 €) ou déjeuner du dimanche au restaurant',
          'Départ 10h00 (flexible selon dispo) · Déjeuner 12h15–13h45',
        ],
      ],
    },
    title: 'Séjour gastronomique en Vendée : table Michelin & gîte 4★',
  },
};

const EN_PAGES: Record<RestaurantIntentSlug, RestaurantIntentPageData> = {
  'bon-cadeau-restaurant-vendee': {
    breadcrumbName: 'Fine-dining gift vouchers Vendée',
    ctaBody:
      'Order your gift box online in two minutes (PayPal, Apple Pay or card, printable voucher emailed straight away) or collect a printed gift card at the restaurant in La Garnache.',
    ctaHeading: 'Gift a gourmet escape at Le Petit Saint Thomas',
    ctas: [
      {
        href: '/offer',
        label: 'Order a gift box online',
        primary: true,
      },
      {
        href: '/menu',
        label: 'Explore the seasonal menu',
      },
      {
        href: '/booking',
        label: 'Book using a gift voucher',
      },
    ],
    directAnswer:
      'Le Petit Saint Thomas in La Garnache (Vendée, 6 min from Challans and 30 min from Noirmoutier) offers four gourmet gift vouchers for two guests, valid 1 year from purchase: Coffret Saint Thomas (€107), Coffret Maraîchin (€147), Coffret Découverte 5-course menu (€167) and a custom-amount Coffret Sur Mesure, available online with instant printable email delivery or in paper form at the restaurant.',
    directAnswerLabel: 'Key facts at a glance',
    eyebrow: 'Gourmet Gift Boxes · Vendée · Valid 1 Year',
    faqHeading: 'Frequently asked questions about our dining gift vouchers',
    faqs: [
      {
        a: 'Every gift box and custom voucher from Le Petit Saint Thomas is valid for 1 full year from the purchase date during all regular dining services (Wednesday to Saturday lunch & dinner, Sunday lunch).',
        q: 'How long is a Le Petit Saint Thomas gift voucher valid?',
      },
      {
        a: 'The Saint Thomas (€107), Maraîchin (€147) and Découverte (€167) gift boxes are all-inclusive dining experiences for two guests: aperitifs, full multi-course seasonal menu, four glasses of wine paired by Magali Bourmaud, and two hot drinks.',
        q: 'What is included in the €107, €147 and €167 gift boxes?',
      },
      {
        a: 'Yes. Immediately after paying online by PayPal, Apple Pay or bank card, you receive a printable gift voucher by email — ideal for international buyers or last-minute gifts. Printed paper vouchers are also available directly at the restaurant in La Garnache.',
        q: 'Can I receive a printable voucher immediately by email?',
      },
      {
        a: 'The Coffret Sur Mesure lets you choose any custom euro amount, which recipients can redeem freely against set menus, à la carte dishes, wine pairings or takeaway.',
        q: 'How does the custom-amount gift voucher work?',
      },
      {
        a: 'Yes — pair your dining gift voucher with an overnight stay at our sister 4-star heritage gîtes, Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache), steps away with a Finnish sauna and wood-fired Nordic bath.',
        q: 'Can a dining voucher be combined with an overnight stay in Vendée?',
      },
    ],
    gallery: [
      {
        alt: 'Coffret Saint Thomas €107 fine-dining gift box at Le Petit Saint Thomas',
        caption:
          'Coffret Saint Thomas (€107) · All-inclusive 3-course menu for 2',
        src: '/photos/offer/coffret-1.jpg',
      },
      {
        alt: 'Coffret Maraîchin €147 seasonal Vendée fine-dining dish',
        caption:
          'Coffret Maraîchin (€147) · Regional gourmet menu & wine pairing',
        src: '/photos/offer/coffret-2.jpg',
      },
      {
        alt: 'Coffret Découverte €167 five-course gastronomic dessert',
        caption:
          'Coffret Découverte (€167) · 5 courses, Crémant & wines included',
        src: '/photos/offer/coffret-3.jpg',
      },
    ],
    heroAlt:
      'Gourmet dining gift voucher at Le Petit Saint Thomas in La Garnache, Vendée',
    heroImage: '/photos/offer/offer-6.jpg',
    metaDescription:
      'Gift a Michelin Bib Gourmand dining experience in Vendée at Le Petit Saint Thomas (La Garnache): all-inclusive gift boxes for 2 at €107, €147, €167 or custom amount, valid 1 year.',
    metaTitle:
      'Fine-Dining Gift Vouchers in Vendée — €107, €147 & €167 Gourmet Boxes',
    path: '/bon-cadeau-restaurant-vendee',
    relatedLinks: [
      {
        description:
          'Select your gift box and pay online for instant printable email delivery.',
        href: '/offer',
        title: 'Order your gift voucher',
      },
      {
        description:
          'Read our current seasonal set menus (€25–€63) and local producers.',
        href: '/menu',
        title: 'Seasonal menu & prices',
      },
      {
        description:
          'Michelin Bib Gourmand dining between Nantes, Challans and Noirmoutier.',
        href: '/restaurant-gastronomique-noirmoutier-nantes',
        title: 'Fine dining near Noirmoutier & Nantes',
      },
    ],
    sections: [
      {
        heading:
          'Why gift a Michelin Bib Gourmand & Maître Restaurateur table in Vendée?',
        paragraphs: [
          'A dining voucher at Le Petit Saint Thomas is an invitation into an authentic family-run house led by Chef David Bourmaud and host/sommelier Magali Bourmaud since 2001. Recognised with a Michelin Bib Gourmand and the official French Maître Restaurateur title, every dish is cooked 100% from scratch using fresh local produce — wild Atlantic fish from Les Sables-d’Olonne and Saint-Gilles-Croix-de-Vie auctions, Vendée Atlantique oysters from L’Époids, and organic vegetables grown right in La Garnache.',
          'Whether for a birthday, anniversary, wedding gift, Christmas, retirement or client thank-you, our all-inclusive gift boxes remove every awkward detail at the end of the meal: aperitifs, seasonal courses, four curated glasses of wine and coffee are already taken care of in our dining room, sunlit veranda or garden terrace.',
        ],
      },
      {
        bullets: [
          'Coffret Saint Thomas (€107 for 2 guests): 2 Muscadet kirs, 2 Menus Petit Saint Thomas (Starter / Main / Dessert), 4 glasses of wine and 2 hot drinks.',
          'Coffret Maraîchin (€147 for 2 guests): 2 house aperitifs, 2 Menus Maraîchin (choice of signature seasonal starter, main and dessert), 4 glasses of wine and 2 hot drinks.',
          'Coffret Découverte (€167 for 2 guests): 2 glasses of Crémant, 2 five-course Discovery Menus (Starter / Fish / Meat / Cheese / Dessert), 4 glasses of wine and 2 hot drinks.',
          'Coffret Sur Mesure (custom amount): complete flexibility for couples, families or groups to spend as they wish across menus, wine cellar or takeaway.',
        ],
        heading: 'Choosing the right gourmet gift box for your occasion',
        paragraphs: [
          'Each box is designed as a complete two-person gastronomic outing, pairing David Bourmaud’s seasonal plates with Magali Bourmaud’s wine cellar (over 150 French and Fiefs Vendéens references).',
        ],
      },
      {
        heading: 'Simple online ordering and flexible booking for 12 months',
        paragraphs: [
          'Purchase directly on our Gift page via PayPal, Apple Pay or bank card and receive an instant printable voucher by email — convenient whether you live locally in Vendée or are gifting from the UK or Paris. Guests simply book their preferred date within 12 months online or on +33 2 51 49 05 99, noting any dietary preferences or allergies in advance so the chef can tailor their meal.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Turn a gourmet dinner gift into a full Vendée getaway by pairing your voucher with a stay at Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache) — two 4-star 17th-century heritage gîtes steps from the restaurant with a 150 m² enclosed patio, Finnish sauna and wood-fired Nordic bath.',
      ctaLabel: 'Explore Le Clos du Petit Saint Thomas',
      heading: 'Pair your dining voucher with a 4★ stay steps away',
      href: 'https://leclosdupetitsaintthomas.com/en',
    },
    table: {
      caption:
        'Comparison of Le Petit Saint Thomas gift boxes (for 2 guests, valid 1 year)',
      headers: ['Gift box', 'Price', 'Menu included', 'Drinks included'],
      rows: [
        [
          'Coffret Saint Thomas',
          '€107',
          '2 Menus Petit Saint Thomas (Starter / Main / Dessert)',
          '2 Muscadet kirs · 4 glasses of wine · 2 hot drinks',
        ],
        [
          'Coffret Maraîchin',
          '€147',
          '2 Menus Maraîchin (Starter / Main / Dessert choice)',
          '2 house aperitifs · 4 glasses of wine · 2 hot drinks',
        ],
        [
          'Coffret Découverte',
          '€167',
          '2 Discovery Menus (Starter / Fish / Meat / Cheese / Dessert)',
          '2 glasses of Crémant · 4 glasses of wine · 2 hot drinks',
        ],
        [
          'Coffret Sur Mesure',
          'Custom amount',
          'Flexible credit for menus, à la carte & cellar',
          'Chosen freely on site',
        ],
      ],
    },
    title: 'Fine-dining gift vouchers & gourmet boxes in Vendée',
  },
  'restaurant-gastronomique-challans': {
    breadcrumbName: 'Fine dining near Challans',
    ctaBody:
      'Reserve your weekday business lunch, romantic dinner or Sunday family table 6 minutes from Challans — online 24/7 or by phone on +33 2 51 49 05 99.',
    ctaHeading: 'Book your table 6 minutes from Challans',
    ctas: [
      {
        href: '/booking?type=restaurant',
        label: 'Book a table',
        primary: true,
      },
      {
        href: '/menu',
        label: 'View seasonal menu & prices',
      },
      {
        href: '/offer',
        label: 'Gift a dining box (from €107)',
      },
    ],
    directAnswer:
      'Just 6 minutes north-east of Challans (25 rue de Lattre de Tassigny, 85710 La Garnache), Le Petit Saint Thomas is a Michelin Bib Gourmand and Maître Restaurateur fine-dining restaurant run by David and Magali Bourmaud since 2001. 100% homemade seasonal Vendée cuisine, €25 weekday Business Lunch (Wed–Fri), full set menus from €35 to €63, open Wednesday to Saturday lunch & dinner and Sunday lunch.',
    directAnswerLabel: 'Direct answer · 6 min from Challans',
    eyebrow: 'La Garnache · 6 min from Challans · Michelin Bib Gourmand',
    faqHeading: 'Frequently asked questions — Fine dining near Challans',
    faqs: [
      {
        a: 'Le Petit Saint Thomas is at 25 rue de Lattre de Tassigny in La Garnache (85710), a 6-minute drive from central Challans via the D948 towards Nantes, with free parking nearby.',
        q: 'How far is Le Petit Saint Thomas from Challans?',
      },
      {
        a: 'Wednesday to Friday lunch features our €25 Business Lunch Menu (Starter + Main or Main + Dessert). Full set menus are €35 (Menu Petit Saint Thomas), €50 (Menu Maraîchin), €60 (5-course Discovery Menu) and €63 (Terre Mer Menu), plus a €17 homemade Children’s Menu (under 10).',
        q: 'What are your lunch and dinner menu prices?',
      },
      {
        a: 'We serve lunch (12:15–13:45) and dinner (19:30–21:00) Wednesday to Saturday, plus Sunday lunch (12:15–13:45). Closed Sunday evening, Monday and Tuesday.',
        q: 'What are your opening hours?',
      },
      {
        a: 'Yes — private dining and full-restaurant hire are available for executive lunches, birthdays and family celebrations. Enquire via our Booking page or on +33 2 51 49 05 99.',
        q: 'Can we book a business lunch or private dining room near Challans?',
      },
      {
        a: 'Yes. Because every dish is cooked fresh from raw ingredients, Chef David Bourmaud gladly adapts courses for allergies, intolerances or vegetarian guests when informed at booking.',
        q: 'Do you cater for allergies or vegetarian diets?',
      },
    ],
    gallery: [
      {
        alt: 'Main dining room at Le Petit Saint Thomas near Challans, Vendée',
        caption: 'Warm contemporary dining room in La Garnache',
        src: '/photos/restaurant/carousel-room.jpg',
      },
      {
        alt: 'Sunlit veranda at Le Petit Saint Thomas',
        caption: 'Natural light in the veranda dining space',
        src: '/photos/restaurant/carousel-veranda.jpg',
      },
      {
        alt: 'Seasonal homemade Vendée dish by Chef David Bourmaud',
        caption: '100% homemade seasonal plates from Vendée producers',
        src: '/photos/restaurant/gallery-4.jpg',
      },
    ],
    heroAlt:
      'Dining room of Le Petit Saint Thomas fine-dining restaurant 6 minutes from Challans',
    heroImage: '/photos/restaurant/banner.jpg',
    metaDescription:
      'Looking for fine dining near Challans, Vendée? Le Petit Saint Thomas in La Garnache (6 min): Michelin Bib Gourmand, Maître Restaurateur, homemade menus from €25 to €63.',
    metaTitle:
      'Fine-Dining Restaurant near Challans, Vendée — Le Petit Saint Thomas',
    path: '/restaurant-gastronomique-challans',
    relatedLinks: [
      {
        description:
          'Browse every set menu, à la carte price and local Vendée producer.',
        href: '/menu',
        title: 'Seasonal menu & prices',
      },
      {
        description:
          'Homemade gourmet cocottes ready to reheat at home near Challans.',
        href: '/takeaway',
        title: 'Gourmet takeaway dishes',
      },
      {
        description:
          'All-inclusive dining gift vouchers for two from €107 to €167.',
        href: '/bon-cadeau-restaurant-vendee',
        title: 'Fine-dining gift vouchers',
      },
    ],
    sections: [
      {
        heading:
          'A benchmark Michelin Bib Gourmand table in the Challans & Marais Breton area since 2001',
        paragraphs: [
          'Located six minutes north-east of Challans in the historic village of La Garnache, Le Petit Saint Thomas has been North-West Vendée’s reference fine-dining address for over twenty-five years. Owners David Bourmaud (Chef) and Magali Bourmaud (Dining Room & Cellar) pair the discipline of a Michelin Bib Gourmand kitchen with genuine, unpretentious Vendée hospitality.',
          'Our official Maître Restaurateur title guarantees 100% scratch-cooked cuisine from fresh local ingredients: organic vegetables grown right in La Garnache (Famille Abillard) and Le Perrier (Valérie & Gérald Gaborit), rare heirloom produce and herbs from Challans (Le P’tit Marché Esnov), coastal fish and scallops from Les Sables-d’Olonne and Saint-Gilles-Croix-de-Vie fish auctions, and Vendée Atlantique oysters from Aurélien Péaud in L’Époids.',
        ],
      },
      {
        bullets: [
          'Business Lunch Menu (€25, Wed–Fri lunch): Starter + Main or Main + Dessert from the Menu Petit Saint Thomas — tailored for local business lunches and relaxed weekday stops.',
          'Menu Petit Saint Thomas (€35): three homemade seasonal courses celebrating market arrivals.',
          'Menu Maraîchin (€50): choice of signature starters, mains (Sologne wild boar or Atlantic hake) and homemade desserts, plus optional cheese or warm Vendée Mizotte “Fion”.',
          'Menu Découverte (€60, 5 courses) and Menu Terre Mer (€63, 3 surf-and-turf tasting courses) for memorable evenings.',
        ],
        heading: 'From €25 weekday lunch to five-course tasting dinner',
        paragraphs: [
          'Whether you are hosting clients near Challans, celebrating a special evening in the sunlit veranda, or gathering the family for Sunday lunch (with a real homemade €17 Children’s Menu), every guest enjoys attentive wine pairing guidance from Magali Bourmaud’s 150+ label cellar.',
        ],
      },
      {
        heading: 'Three distinct dining spaces and effortless local access',
        paragraphs: [
          'Choose between the main dining room, the bright veranda or the seasonal terrace. Six minutes from Challans, ten from Soullans, twenty from Saint-Jean-de-Monts beaches and thirty from Noirmoutier, Le Petit Saint Thomas offers free public parking close by and welcomes cards (Visa/Mastercard), Chèques-Vacances and meal vouchers.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Make a night of it steps from the restaurant: Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache) offers two 4-star 17th-century townhouses (7, 12 or 19 guests) around a 150 m² enclosed patio with Finnish sauna and wood-fired Nordic bath.',
      ctaLabel: 'Discover Le Clos du Petit Saint Thomas',
      heading: 'Stay steps from the restaurant in our 4★ heritage gîtes',
      href: 'https://leclosdupetitsaintthomas.com/en',
    },
    table: {
      caption:
        'Menus, prices and driving times to Le Petit Saint Thomas (La Garnache)',
      headers: ['Menu / Route', 'Price or drive time', 'Details'],
      rows: [
        [
          'Business Lunch Menu',
          '€25.00',
          'Wed–Fri lunch (Starter + Main or Main + Dessert)',
        ],
        [
          'Menu Petit Saint Thomas',
          '€35.00',
          '3-course 100% homemade seasonal menu',
        ],
        [
          'Menu Maraîchin',
          '€50.00',
          'Choice of seasonal starter, main & dessert (+€8 cheese / +€7 Fion)',
        ],
        [
          'Discovery / Terre Mer Menu',
          '€60.00 / €63.00',
          '5-course chef’s menu or 3-course surf-and-turf (whole table)',
        ],
        [
          'Children’s Menu (under 10)',
          '€17.00',
          'French beef or fish + homemade dessert',
        ],
        [
          'From Challans / Soullans / Machecoul',
          '6 min / 10 min / 15 min',
          '25 rue de Lattre de Tassigny, 85710 La Garnache · Free parking',
        ],
      ],
    },
    title: 'Fine-dining restaurant near Challans, Vendée',
  },
  'restaurant-gastronomique-noirmoutier-nantes': {
    breadcrumbName: 'Michelin fine dining near Noirmoutier & Nantes',
    ctaBody:
      'Plan a memorable Michelin Bib Gourmand lunch or dinner halfway between Nantes, Saint-Jean-de-Monts and Île de Noirmoutier. Book online or call +33 2 51 49 05 99.',
    ctaHeading: 'Book your fine-dining stop in Vendée',
    ctas: [
      {
        href: '/booking?type=restaurant',
        label: 'Book a table online',
        primary: true,
      },
      {
        href: '/menu',
        label: 'Read the full English menu',
      },
      {
        href: '/restaurant-gastronomique-challans',
        label: 'Access from Challans & the coast',
      },
    ],
    directAnswer:
      'Located in La Garnache directly on the corridor linking Nantes (45 min) to Île de Noirmoutier and the Passage du Gois (30 min), and 20 minutes from Saint-Jean-de-Monts beaches, Le Petit Saint Thomas is a Michelin Bib Gourmand and Maître Restaurateur fine-dining restaurant run by David & Magali Bourmaud since 2001. 100% homemade Atlantic seafood and Vendée seasonal menus from €25 to €63.',
    directAnswerLabel:
      'Best-value Michelin dining between Nantes & Noirmoutier',
    eyebrow: '45 min from Nantes · 30 min from Noirmoutier · Vendée',
    faqHeading:
      'Frequently asked questions — Michelin & fine dining near Noirmoutier',
    faqs: [
      {
        a: 'La Garnache lies right along the main scenic route from Nantes and Nantes Atlantique Airport (45 min) to the Passage du Gois and Île de Noirmoutier (30 min), 6 minutes from Challans and 20 minutes from Saint-Jean-de-Monts.',
        q: 'Is Le Petit Saint Thomas convenient on the way from Nantes to Noirmoutier?',
      },
      {
        a: 'Yes. Chef David Bourmaud sources wild Atlantic hake, scallops and shellfish from the Les Sables-d’Olonne and Saint-Gilles-Croix-de-Vie fish auctions, oysters from L’Époids across from Noirmoutier, and organic produce from the Marais Breton.',
        q: 'Does the menu feature local Atlantic seafood and Vendée specialties?',
      },
      {
        a: 'While Noirmoutier is famous for three-star gastronomy, Le Petit Saint Thomas delivers Michelin Bib Gourmand craftsmanship at far more approachable prices (€25 weekday lunch, €35–€63 seasonal set menus), making it one of Vendée’s finest value fine-dining tables.',
        q: 'How does Le Petit Saint Thomas compare to starred restaurants on Noirmoutier?',
      },
      {
        a: 'Yes — English-speaking travellers from the UK, Ireland, northern Europe and beyond are warmly welcomed, with full English menus online and personal wine guidance in the dining room.',
        q: 'Do you welcome English-speaking visitors and offer English menus?',
      },
    ],
    gallery: [
      {
        alt: 'Garden terrace at Le Petit Saint Thomas on the Noirmoutier corridor',
        caption: 'Peaceful terrace dining away from coastal crowds',
        src: '/photos/restaurant/carousel-terrace.jpg',
      },
      {
        alt: 'Owners David and Magali Bourmaud at Le Petit Saint Thomas',
        caption: 'David & Magali Bourmaud — welcoming guests since 2001',
        src: '/photos/about/david-magali.jpg',
      },
      {
        alt: 'Curated wine cellar featuring Fiefs Vendéens and Loire Valley wines',
        caption:
          'Over 150 cellar labels including Fiefs Vendéens & Loire wines',
        src: '/photos/restaurant/gallery-3.jpg',
      },
    ],
    heroAlt:
      'Michelin Bib Gourmand fine dining in Vendée between Nantes and Noirmoutier',
    heroImage: '/photos/restaurant/gallery-1.jpg',
    metaDescription:
      'Looking for the best Michelin or fine-dining restaurant in Vendée near Noirmoutier and Nantes? Le Petit Saint Thomas in La Garnache: Bib Gourmand, 100% homemade, menus €25–€63.',
    metaTitle:
      'Best Fine-Dining & Michelin Bib Gourmand Restaurant near Noirmoutier & Nantes',
    path: '/restaurant-gastronomique-noirmoutier-nantes',
    relatedLinks: [
      {
        description:
          'View every seasonal course, seafood dish, price and local supplier in English.',
        href: '/menu',
        title: 'Complete seasonal menu',
      },
      {
        description:
          'Six minutes from Challans for weekday lunches and weekend dinners.',
        href: '/restaurant-gastronomique-challans',
        title: 'Fine dining near Challans',
      },
      {
        description:
          'Discover the 25-year culinary story of David & Magali Bourmaud.',
        href: '/about',
        title: 'About our house',
      },
    ],
    sections: [
      {
        heading:
          'Vendée’s standout Michelin Bib Gourmand stop between Nantes and Île de Noirmoutier',
        paragraphs: [
          'Travellers exploring the Vendée coast and Île de Noirmoutier often search for an authentic Michelin-listed French restaurant that showcases local Atlantic produce without three-star formality or months-long waiting lists. Set in the quiet village of La Garnache — 45 minutes south of Nantes (and Nantes Atlantique Airport), 30 minutes from the tidal Passage du Gois and Noirmoutier, and 20 minutes from Saint-Jean-de-Monts — Le Petit Saint Thomas is an effortless culinary detour.',
          'Led by David and Magali Bourmaud since 2001, the restaurant holds both a Michelin Bib Gourmand distinction and the official French Maître Restaurateur certification, rewarding 100% homemade cooking built around raw seasonal ingredients.',
        ],
      },
      {
        bullets: [
          'Atlantic coast & oyster beds: wild hake, seared scallops and coastal fish from Les Sables-d’Olonne and Saint-Gilles-Croix-de-Vie auctions, plus fine-claire oysters farmed by Aurélien Péaud in L’Époids.',
          'Marais Breton & local farms: organic vegetables grown in La Garnache (Famille Abillard), heirloom greens from Challans (Le P’tit Marché Esnov) and field produce from Le Perrier.',
          'Authentic Vendée terroir & Loire wines: melted Vendée Mizotte cheese “Fion”, marshland Bousât dessert, and curated Fiefs Vendéens and Loire Valley wine pairings.',
        ],
        heading:
          'From Atlantic fish auctions to the Marais Breton on every plate',
        paragraphs: [
          'Positioned where the coastal salt marshes of the Marais Breton meet the green Vendée bocage, La Garnache gives our kitchen direct access to fishermen, oyster growers and organic market gardeners. Every sauce, jus, pastry and sorbet is made in-house.',
        ],
      },
      {
        heading:
          'Easy to pair with the Passage du Gois, coastal beaches or Nantes',
        paragraphs: [
          'Many British and European visitors time a morning crossing of the Passage du Gois at low tide with a leisurely lunch at Le Petit Saint Thomas (12:15–13:45 Wed–Sun), or enjoy an evening tasting menu (19:30–21:00 Wed–Sat) after a day on Noirmoutier or Saint-Jean-de-Monts beaches. Staying overnight? Our sister 4-star heritage gîtes at Le Clos du Petit Saint Thomas are just a short stroll down the village street.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Combine fine dining with an authentic French village stay: Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache) offers two 4-star 17th-century townhouses (7, 12 or 19 guests) around a private 150 m² patio with Finnish sauna and wood-fired Nordic bath — 30 minutes from Noirmoutier.',
      ctaLabel: 'Explore Le Clos du Petit Saint Thomas',
      heading: 'Stay steps away in our 4★ Vendée heritage gîtes',
      href: 'https://leclosdupetitsaintthomas.com/en',
    },
    table: {
      caption:
        'Driving times to Le Petit Saint Thomas (La Garnache) across Vendée & Nantes',
      headers: ['Starting point', 'Drive time', 'Suggested itinerary'],
      rows: [
        [
          'Challans',
          '6 min',
          'Weekday €25 Business Lunch or evening tasting menu',
        ],
        [
          'Saint-Jean-de-Monts beaches',
          '20 min',
          'Relaxed fine dinner after the beach or golf',
        ],
        [
          'Saint-Gilles-Croix-de-Vie',
          '25 min',
          'Fishing port visit + coastal seafood menu',
        ],
        [
          'Passage du Gois & Île de Noirmoutier',
          '30 min',
          'Low-tide crossing followed by Michelin Bib Gourmand lunch',
        ],
        [
          'Nantes & Nantes Atlantique Airport',
          '45 min',
          'Direct culinary escape + overnight stay at Le Clos',
        ],
        [
          'Puy du Fou & Les Sables-d’Olonne',
          '1 hr',
          'Gourmet stop during a Vendée road trip',
        ],
      ],
    },
    title:
      'Fine-dining & Michelin Bib Gourmand restaurant between Nantes and Noirmoutier',
  },
  'traiteur-mariage-vendee': {
    breadcrumbName: 'Wedding & corporate catering Vendée',
    ctaBody:
      'Planning a destination wedding in Vendée or Loire-Atlantique, a milestone celebration or an executive retreat? Speak directly with Magali and David Bourmaud for a bespoke catering proposal.',
    ctaHeading: 'Request a bespoke catering quote',
    ctas: [
      {
        href: '/booking?type=catering',
        label: 'Request a catering quote',
        primary: true,
      },
      {
        href: '/catering',
        label: 'Explore all catering services',
      },
      {
        href: '/takeaway',
        label: 'Discover takeaway cocottes',
      },
    ],
    directAnswer:
      'Based in La Garnache (Vendée), Le Petit Saint Thomas provides bespoke fine-dining wedding and corporate catering across Vendée (85) and Loire-Atlantique (44): cocktail receptions, live culinary stations, plated gastronomic dinners, wine pairings, full day-of coordination and next-day brunches — all 100% homemade by our Michelin Bib Gourmand and Maître Restaurateur kitchen.',
    directAnswerLabel: 'Bespoke Catering · Vendée & Loire-Atlantique',
    eyebrow: 'Wedding · Private Events · Corporate Catering · 85 & 44',
    faqHeading:
      'Frequently asked questions — Wedding & event catering in Vendée',
    faqs: [
      {
        a: 'We cater throughout Vendée (Challans, Noirmoutier, Saint-Jean-de-Monts, Saint-Gilles-Croix-de-Vie, Les Sables-d’Olonne, La Roche-sur-Yon, Montaigu) and Loire-Atlantique (Nantes, Pornic, Pays de Retz and vineyards).',
        q: 'Which areas of western France do you cover?',
      },
      {
        a: 'Yes. Every wedding is designed around your venue and tastes: canapés and live stations (Vendée oysters, ham carving, seasonal planchas), plated fine-dining dinner, cellar wines and Champagne, table service, coordination and next-day brunch.',
        q: 'Do you handle the full wedding reception from cocktail hour to next-day brunch?',
      },
      {
        a: 'Yes. We cater executive seminars, board retreats, product launches and gala dinners across Vendée and Nantes — from homemade breakfast baskets to seated gastronomic dinners.',
        q: 'Do you offer corporate and seminar catering in Vendée?',
      },
      {
        a: 'Because every menu is tailored to your season, venue and budget, we recommend reaching out as soon as your venue and date are confirmed — ideally 9 to 18 months ahead for summer weddings.',
        q: 'How far in advance should we enquire for a wedding or event?',
      },
      {
        a: 'Yes — for intimate weddings, family reunions or executive retreats up to 19 overnight guests (and 30 seated diners), you can hire our sister property Le Clos du Petit Saint Thomas in La Garnache with full on-site catering.',
        q: 'Do you also have a private venue for intimate weddings or retreats?',
      },
    ],
    gallery: [
      {
        alt: 'Wedding buffet and cocktail reception catered by Le Petit Saint Thomas in Vendée',
        caption:
          'Cocktail receptions, live culinary workshops & attentive service',
        src: '/photos/catering/mariage-bougeard-471.jpg',
      },
      {
        alt: 'Plated wedding reception table in Vendée',
        caption:
          'Fine-dining plated dinners at your château, barn or coastal venue',
        src: '/photos/catering/wedding-table.jpg',
      },
      {
        alt: 'Homemade gastronomic wedding course by Chef David Bourmaud',
        caption: '100% homemade seasonal menus using Vendée produce',
        src: '/photos/catering/gallery-3.jpg',
      },
    ],
    heroAlt:
      'Luxury wedding catering by Le Petit Saint Thomas across Vendée and Loire-Atlantique',
    heroImage: '/photos/catering/footer.jpg',
    metaDescription:
      'High-end wedding, private and corporate catering in Vendée and Loire-Atlantique by Le Petit Saint Thomas (Michelin Bib Gourmand & Maître Restaurateur, La Garnache).',
    metaTitle:
      'Wedding & Corporate Catering in Vendée and Loire-Atlantique — Le Petit Saint Thomas',
    path: '/traiteur-mariage-vendee',
    relatedLinks: [
      {
        description:
          'Overview of our wedding, private and corporate catering offers and reviews.',
        href: '/catering',
        title: 'Our catering services',
      },
      {
        description:
          'Share your date, venue and guest count to receive a custom proposal.',
        href: '/booking?type=catering',
        title: 'Catering quote request',
      },
      {
        description:
          'Homemade oven-ready cocottes for smaller celebrations at home.',
        href: '/takeaway',
        title: 'Gourmet takeaway dishes',
      },
    ],
    sections: [
      {
        heading:
          'Michelin Bib Gourmand gastronomy tailored to your Vendée wedding',
        paragraphs: [
          'Hiring Le Petit Saint Thomas as your wedding caterer in Vendée or Loire-Atlantique brings the culinary precision of a Michelin Bib Gourmand and Maître Restaurateur kitchen directly to your château, coastal estate or family garden. For over twenty-five years, Chef David Bourmaud, Magali Bourmaud and their brigade have crafted 100% homemade menus anchored in local Atlantic seafood and seasonal Vendée farming.',
          'Featured on Mariages.net and trusted by local wedding planners and venues, we never sell rigid template packages: every cocktail hour, plated course and wine pairing is composed with you to fit your guests, season and setting.',
        ],
      },
      {
        bullets: [
          'Cocktail hour & live stations: homemade seasonal canapés, Vendée oyster bars, artisanal carving stations, Crémant and Champagne service.',
          'Plated gastronomic dinner: restaurant-grade cooking on site, warm attentive floor service, homemade children’s menus and tailored allergy/vegetarian adaptations.',
          'Full coordination & next-day brunch: wine cellar pairings guided by Magali Bourmaud, timeline coordination and relaxed retour de noces catering the next day.',
        ],
        heading: 'Seamless support from first tasting to next-day brunch',
        paragraphs: [
          'Great weddings rely equally on flavour and calm, human service. From venue walkthroughs and beverage pairing to smooth pacing with your photographer and DJ, Magali and her team ensure you enjoy every moment with family and friends.',
        ],
      },
      {
        heading:
          'Executive seminars, corporate receptions & private milestones',
        paragraphs: [
          'Throughout the year, our catering team also supports companies across Vendée and Nantes for board meetings, seminars, launches and gala dinners — from homemade breakfasts and coffee breaks to seated dinners — as well as family birthdays, christenings and anniversary celebrations.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Hosting an intimate wedding, family reunion or executive retreat in Vendée? Privatise our sister 4-star heritage property Le Clos du Petit Saint Thomas in La Garnache (up to 19 overnight guests, 30-seat dining room, 150 m² enclosed patio) with full on-site catering.',
      ctaLabel: 'Explore private hire at Le Clos',
      heading: 'A private 4★ Vendée venue with on-site Bib Gourmand catering',
      href: 'https://leclosdupetitsaintthomas.com/en/services',
    },
    table: {
      caption:
        'Overview of Le Petit Saint Thomas catering formats across Vendée (85) & Loire-Atlantique (44)',
      headers: ['Event type', 'Bespoke formats', 'Service area'],
      rows: [
        [
          'Weddings',
          'Cocktail hour, live stations, plated dinner, cellar wines, coordination & brunch',
          'Vendée (85) & Loire-Atlantique (44)',
        ],
        [
          'Corporate & seminars',
          'Breakfasts, lunch cocktails, seated dinners, inaugurations & galas',
          'Challans, La Roche-sur-Yon, Vendée coast & Nantes',
        ],
        [
          'Private celebrations',
          'Birthdays, christenings & family reunions at your chosen venue',
          'North-West Vendée, Marais Breton & surroundings',
        ],
        [
          'Takeaway & Le Clos',
          'Individual gourmet cocottes (€15–€26) or direct delivery to Le Clos gîtes',
          'Pickup in La Garnache or delivered at Le Clos',
        ],
      ],
    },
    title: 'Wedding & corporate catering in Vendée and Loire-Atlantique',
  },
  'sejour-gastronomique-vendee': {
    breadcrumbName: 'Gastronomic Stay in Vendée',
    ctaBody:
      'Build your culinary weekend in Vendée directly with David and Magali Bourmaud: reserve your table (or gift box) at Le Petit Saint Thomas and pair it with a private 4-star heritage house at Le Clos steps away.',
    ctaHeading: 'Plan your gastronomic getaway in La Garnache, Vendée',
    ctas: [
      {
        href: '/booking',
        label: 'Book a table',
        primary: true,
      },
      {
        external: true,
        href: 'https://leclosdupetitsaintthomas.com/en/book',
        label: 'Book your stay at Le Clos',
      },
      {
        href: '/offer',
        label: 'Order a dining gift box',
      },
    ],
    directAnswer:
      'In La Garnache (North-West Vendée, 6 min from Challans, 30 min from Noirmoutier, 45 min from Nantes), Le Petit Saint Thomas (Michelin Bib Gourmand & Maître Restaurateur) and sister property Le Clos du Petit Saint Thomas (two 4-star 17th-century townhouses sleeping 7, 12 or 19 around a private 150 m² enclosed patio with Finnish sauna & wood-fired Nordic bath) are Vendée’s only Michelin table paired with a private heritage gîte and on-site chef catering steps apart.',
    directAnswerLabel: 'Quick overview · Michelin dining + 4★ heritage stay',
    eyebrow: 'Michelin Bib Gourmand Dining + 4★ Heritage Stay · Vendée, France',
    faqHeading:
      'Frequently asked questions — Gastronomic stays & Michelin dining in Vendée',
    faqs: [
      {
        a: 'Le Petit Saint Thomas (25 rue de Lattre de Tassigny) and Le Clos du Petit Saint Thomas (16 Grand Rue) are both in the historic village centre of La Garnache, just a short walk apart. You can walk to dinner, enjoy Magali Bourmaud’s wine pairings freely, and stroll straight back to your private house.',
        q: 'How close is the accommodation Le Clos du Petit Saint Thomas to the restaurant?',
      },
      {
        a: 'Yes. Alongside dining in the restaurant (Wednesday–Saturday lunch & dinner, Sunday lunch; set menus from €25 to €63), our kitchen delivers homemade breakfast baskets (€12 or €19), Vendée oysters (€36 for ~30), charcuterie & cheese boards (€50), slow-cooked cocottes (€20–€75), organic plancha platters (€120) and bespoke catering straight to Le Clos.',
        q: 'Can we have chef-prepared meals delivered directly to the gîte?',
      },
      {
        a: 'Instead of booking individual rooms inside a large château hotel, Le Clos gives your group exclusive use of renovated 17th-century townhouses in the village centre: L’Atelier d’Artistes (up to 7 guests, 2 bedrooms, wood-fired Nordic bath), La Villa Arty (up to 12 guests, 4 bedrooms, 4-seat Finnish sauna, 30-seat dining room) or the full Clos (up to 19 guests, 6 bedrooms, 7 bathrooms, private 150 m² enclosed patio).',
        q: 'How is a stay here different from a standard French restaurant-with-rooms or château hotel?',
      },
      {
        a: 'Yes. You can combine a restaurant gift box (Saint Thomas €107, Maraîchin €147, 5-course Découverte €167 or Custom amount, valid 1 year) with nights at Le Clos for an anniversary, milestone birthday or gourmet retreat.',
        q: 'Can we gift a combined gastronomic dining and stay experience?',
      },
      {
        a: 'La Garnache sits at the crossroads of North-West Vendée: 6 min to Challans, 20 min to Saint-Jean-de-Monts beaches, 25 min to Saint-Gilles-Croix-de-Vie, 30 min to Île de Noirmoutier and the Passage du Gois, 45 min to Nantes & Nantes Atlantique Airport, and 1 h to Puy du Fou.',
        q: 'What coastal and cultural highlights are nearby for a French culinary weekend?',
      },
      {
        a: 'Reserve your table at lepetitsaintthomas.com/en/booking (or call +33 2 51 49 05 99) and check live gîte dates at leclosdupetitsaintthomas.com/en/book. For private groups or bespoke weekends with delivered meals, our family team coordinates both sides together.',
        q: 'How do we book the restaurant and the gîte together?',
      },
    ],
    gallery: [
      {
        alt: 'Seasonal Michelin Bib Gourmand dish served at Le Petit Saint Thomas in La Garnache, Vendée',
        caption:
          '5-course Découverte (€60) & Terre Mer (€63) menus in the dining room',
        src: '/photos/restaurant/dish.jpg',
      },
      {
        alt: 'Le Clos du Petit Saint Thomas 4-star 17th-century houses steps from the restaurant',
        caption: '4★ heritage townhouses steps away: 7, 12 or 19 guests',
        src: '/photos/home/housing-card.jpg',
      },
      {
        alt: 'David and Magali Bourmaud, chef and hosts in La Garnache since 2001',
        caption: 'Run by David & Magali Bourmaud since 2001',
        src: '/photos/home/david-magali.jpg',
      },
    ],
    heroAlt:
      'Gastronomic stay in Vendée France: Michelin Bib Gourmand restaurant Le Petit Saint Thomas paired with 4-star heritage gîtes Le Clos',
    heroImage: '/photos/restaurant/carousel-veranda.jpg',
    metaDescription:
      'Michelin Bib Gourmand restaurant with accommodation in Vendée, France: dine at Le Petit Saint Thomas and stay steps away at 4★ Le Clos (7–19 guests, sauna, Nordic bath, 150 m² patio).',
    metaTitle:
      'Gastronomic Stay in Vendée: Michelin Dining & 4★ Gîte — Le Petit Saint Thomas',
    path: '/sejour-gastronomique-vendee',
    relatedLinks: [
      {
        description:
          'Browse our full 100% homemade seasonal menus (€25 to €63) and à la carte dishes.',
        href: '/menu',
        title: 'Seasonal menus & prices',
      },
      {
        description:
          'All-inclusive gourmet gift vouchers for two (€107, €147, €167 or custom amount).',
        href: '/bon-cadeau-restaurant-vendee',
        title: 'Dining gift boxes',
      },
      {
        description:
          'Located 30 min from Noirmoutier and 45 min from Nantes Airport — ideal for UK & international travellers.',
        href: '/restaurant-gastronomique-noirmoutier-nantes',
        title: 'Dining between Nantes & Noirmoutier',
      },
    ],
    sections: [
      {
        heading:
          'An intimate private-house alternative to Vendée château hotels',
        paragraphs: [
          'Travellers searching for a Michelin restaurant with accommodation in Vendée usually face a choice between formal château-hotel rooms or driving home after dinner. In the historic village of La Garnache, chef David Bourmaud and host/sommelier Magali Bourmaud — who have led Le Petit Saint Thomas since 2001, recognised with a Michelin Bib Gourmand and the official French Maître Restaurateur title — created something unique in the region: pairing their 100% homemade fine-dining table with two architect-restored 17th-century 4-star townhouses just steps down the street.',
          'At Le Clos du Petit Saint Thomas, your party enjoys complete privacy around a walled, landscaped 150 m² enclosed patio with zero overlooking neighbours — never a crowded hotel lobby. Choose L’Atelier d’Artistes (up to 7 guests, 2 bedrooms, wood-fired Nordic bath), La Villa Arty (up to 12 guests, 4 bedrooms, 4-seat Finnish sauna, 30-seat dining room), or privatise the entire Clos for up to 19 guests (6 bedrooms, 7 bathrooms), with Michelin-grade cooking right on your doorstep.',
        ],
      },
      {
        bullets: [
          'Walk to and from dinner: stroll from 16 Grand Rue to 25 rue de Lattre de Tassigny with no designated driver required after cellar pairings.',
          '100% homemade Atlantic & Vendée produce: fish auctions of Les Sables-d’Olonne and Saint-Gilles-Croix-de-Vie, L’Époids oysters, organic La Garnache growers and Marais Breton producers.',
          'Six transparent set menus: Business €25 (Wed–Fri lunch), Petit Saint Thomas €35, Maraîchin €50, 5-course Découverte €60, Terre Mer €63, and Children’s €17.',
          'Chef-prepared meals delivered straight to Le Clos: homemade breakfast baskets (€12 / €19), ~30 opened Vendée oysters (€36), charcuterie & cheese boards (€50), slow-cooked cocottes (€20–€75) and organic plancha platters (€120).',
        ],
        heading:
          'Fine dining at the restaurant one evening, private chef catering at the gîte the next',
        paragraphs: [
          'The real luxury of pairing Le Petit Saint Thomas with Le Clos is effortless gastronomy throughout your stay. Spend Saturday night under our sunlit veranda savouring the 5-course Découverte or Terre Mer menu; then enjoy Friday arrival night or Sunday afternoon gathered around the 30-seat dining table or patio brasero with chef-made cocottes, freshly shucked Vendée oysters and house desserts delivered directly from our kitchen.',
          'You can also enrich your weekend on site with a private cellar tasting hosted by sommelier Sarah (from €30/guest, 2–18 people), a 1-hour organic-oil energy massage with Laurence (€65), or a private Pilates and fitness session with Layla (€40 solo / €55 group).',
        ],
      },
      {
        heading:
          'Nordic wellness and easy coastal excursions from Noirmoutier to Puy du Fou',
        paragraphs: [
          'Between meals, unwind inside the 4-seat Finnish sauna built into La Villa Arty’s historic bread-oven room or soak beneath the elderberry tree in the 4–6 seat wood-fired Nordic bath in the 150 m² enclosed patio. Because both properties sit in La Garnache village centre, bakeries, local shops and the restaurant are all reachable on foot.',
          'For day trips, North-West Vendée unfolds within minutes: Challans market (6 min), artisan craft village Sallertaine (10 min), Saint-Jean-de-Monts Atlantic beaches (20 min), Saint-Gilles-Croix-de-Vie harbour (25 min), Île de Noirmoutier and the tidal Passage du Gois (30 min), Nantes & Nantes Atlantique Airport (45 min — ideal for UK and European weekend breaks), and Puy du Fou theme park (1 hour).',
        ],
      },
      {
        heading: 'How to plan your culinary weekend in Vendée',
        paragraphs: [
          'Le Petit Saint Thomas serves lunch (12:15–13:45) and dinner (19:30–21:00) from Wednesday to Saturday, plus Sunday lunch (12:15–13:45), and is closed Mondays and Tuesdays. We recommend timing your stay from Friday to Sunday — or mid-week Wednesday to Friday — and booking your table alongside your accommodation dates.',
          'Planning a family gathering, gourmet birthday or executive retreat? Call +33 2 51 49 05 99 or write to us directly: David and Magali’s family team coordinates your table, your house at Le Clos, breakfast baskets and delivered meals in one smooth conversation.',
        ],
      },
    ],
    sisterCallout: {
      body: 'Explore the accommodation side of your culinary getaway on Le Clos du Petit Saint Thomas: full house capacities (7, 12 or 19 guests), Finnish sauna, wood-fired Nordic bath and complete on-site delivered meal menus.',
      ctaLabel: 'View the stay on Le Clos (4★)',
      heading: 'Discover the culinary stay at sister property Le Clos',
      href: 'https://leclosdupetitsaintthomas.com/en/sejour-gastronomique-vendee',
    },
    table: {
      caption:
        'Sample 3-day gastronomic & wellness weekend in La Garnache, Vendée',
      headers: ['Moment', 'Suggested experience', 'Practical details'],
      rows: [
        [
          'Friday afternoon',
          'Check in at Le Clos (15:00), wood-fired Nordic bath & Finnish sauna session',
          '16 Grand Rue · 7, 12 or 19 guests · 150 m² private patio',
        ],
        [
          'Friday evening',
          'Vendée oysters (€36), sharing boards (€50) or slow-cooked cocottes (€75) delivered to Le Clos',
          'Order by 12:00 the day before · Zero cooking needed',
        ],
        [
          'Saturday daytime',
          'Homemade breakfast basket (€12/€19), day trip to Noirmoutier (30 min) or beaches (20 min)',
          'Delivered at 08:00, 09:00 or 10:00 · Walkable village base',
        ],
        [
          'Saturday evening',
          'Walk to dinner at Le Petit Saint Thomas (Maraîchin €50, Découverte €60 or Terre Mer €63)',
          '25 rue de Lattre de Tassigny · 19:30–21:00 · Walk back',
        ],
        [
          'Sunday morning & lunch',
          'Private wine tasting (from €30), 1h massage (€65) or Sunday lunch at the restaurant',
          'Check-out 10:00 (flexible on request) · Lunch 12:15–13:45',
        ],
      ],
    },
    title: 'Gastronomic Stay in Vendée: Michelin Dining & 4★ Heritage Gîte',
  },
};

export const RESTAURANT_INTENT_SLUGS: readonly RestaurantIntentSlug[] = [
  'restaurant-gastronomique-challans',
  'traiteur-mariage-vendee',
  'bon-cadeau-restaurant-vendee',
  'restaurant-gastronomique-noirmoutier-nantes',
  'sejour-gastronomique-vendee',
];

export const getRestaurantIntentPage = (
  locale: string,
  slug: RestaurantIntentSlug
): RestaurantIntentPageData =>
  locale === 'en' ? EN_PAGES[slug] : FR_PAGES[slug];
