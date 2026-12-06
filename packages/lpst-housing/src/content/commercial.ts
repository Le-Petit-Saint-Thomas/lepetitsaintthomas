// Single source of truth for Le Clos du Petit Saint Thomas commercial facts:
// stay rules, booking terms, deposits, seasonal formats, and complete FR + EN
// transcriptions of all 6 printed à-la-carte service menus (/photos/services/menus/*.webp).

export interface HousingOfferFact {
  readonly bathrooms: number;
  readonly bedrooms: number;
  readonly depositEur: number;
  readonly depositLabel: string;
  readonly idealFor: string;
  readonly maxGuests: number;
  readonly name: string;
  readonly outdoorSummary: string;
  readonly rateSummary: string;
  readonly slug:
    | 'l-atelier-d-artistes'
    | 'la-villa-arty'
    | 'le-clos-du-petit-saint-thomas';
  readonly stayFormats: string;
  readonly wellness: string;
}

export interface StayRuleBlock {
  readonly body: string;
  readonly title: string;
}

export interface BookingRatesCatalog {
  readonly compareEyebrow: string;
  readonly compareHeading: string;
  readonly compareIntro: string;
  readonly contractLinkLabel: string;
  readonly directBookingNote: string;
  readonly offers: readonly HousingOfferFact[];
  readonly rulesEyebrow: string;
  readonly rulesHeading: string;
  readonly rules: readonly StayRuleBlock[];
  readonly slugSectionEyebrow: string;
  readonly slugSectionHeading: string;
  readonly viewServicesLabel: string;
}

export interface ServiceMenuItem {
  readonly detail?: string;
  readonly name: string;
  readonly priceEur?: number;
  readonly priceLabel: string;
}

export interface ServiceMenuGroup {
  readonly items: readonly ServiceMenuItem[];
  readonly subtitle?: string;
  readonly title: string;
}

export interface ServiceMenuCategory {
  readonly contactNote: string;
  readonly groups: readonly ServiceMenuGroup[];
  readonly id: string;
  readonly intro: string;
  readonly number: string;
  readonly provider: string;
  readonly title: string;
}

export interface ServicesMenuCatalog {
  readonly bookCta: string;
  readonly categories: readonly ServiceMenuCategory[];
  readonly contactCta: string;
  readonly eyebrow: string;
  readonly heading: string;
  readonly intro: string;
}

const FR_BOOKING_RATES: BookingRatesCatalog = {
  compareEyebrow: 'Tarifs, capacités & conditions de séjour',
  compareHeading: 'Trois configurations 4 étoiles à La Garnache',
  compareIntro:
    'Consultez les disponibilités et tarifs saisonniers en direct dans le calendrier OpenPro ci-dessus, sans commission de plateforme. Les deux bâtisses du XVIIᵉ siècle (plus de 400 m² au total autour d’un patio clos de 150 m² en plein bourg de La Garnache) se louent séparément ou réunies pour vos séjours en Vendée.',
  contractLinkLabel: 'Consulter le contrat de location complet',
  directBookingNote:
    'Réservation directe sans frais d’intermédiaire · Pour une privatisation d’événement à la demi-journée, à la journée ou un séminaire sur mesure, contactez Magali & David Bourmaud au 02 51 49 05 99 ou à contact@leclosdupetitsaintthomas.com.',
  offers: [
    {
      bathrooms: 2,
      bedrooms: 2,
      depositEur: 2000,
      depositLabel: '2 000 € (chèque non encaissé)',
      idealFor:
        'Familles, couples d’amis ou petits séjours bien-être jusqu’à 7 personnes',
      maxGuests: 7,
      name: "L'Atelier d'Artistes",
      outdoorSummary:
        'Grande verrière sur le patio arboré de 150 m² (partagé si la Villa Arty est louée séparément)',
      rateSummary:
        'Tarif saisonnier en direct selon les dates (week-end, court séjour ou semaine) — taxe de séjour, eau, gaz et électricité inclus.',
      slug: 'l-atelier-d-artistes',
      stayFormats: 'Week-ends, courts séjours, semaines & privatisations',
      wellness: 'Bain nordique extérieur 4 à 6 places chauffé au feu de bois',
    },
    {
      bathrooms: 5,
      bedrooms: 4,
      depositEur: 2000,
      depositLabel: '2 000 € (chèque non encaissé)',
      idealFor:
        'Grandes familles, amis ou équipes jusqu’à 12 personnes (salle à manger jusqu’à 30 convives)',
      maxGuests: 12,
      name: 'La Villa Arty',
      outdoorSummary:
        'Entrée privative et accès au patio de 150 m² avec brasero et plancha professionnelle',
      rateSummary:
        'Tarif saisonnier en direct selon les dates (week-end, court séjour ou semaine) — taxe de séjour, eau, gaz et électricité inclus.',
      slug: 'la-villa-arty',
      stayFormats: 'Week-ends, courts séjours, semaines & privatisations',
      wellness:
        'Sauna finlandais 4 places dans l’ancienne pièce du four à pain',
    },
    {
      bathrooms: 7,
      bedrooms: 6,
      depositEur: 4000,
      depositLabel: '4 000 € (2 × 2 000 €, chèques non encaissés)',
      idealFor:
        'Cousinades, mariages en petit comité, séminaires d’entreprise et grands groupes jusqu’à 19 couchages',
      maxGuests: 19,
      name: 'Le Clos du Petit Saint Thomas (privatisation complète)',
      outdoorSummary:
        'Patio clos de 150 m² entièrement privatisé et sans vis-à-vis, plancha, brasero et grande table de jardin',
      rateSummary:
        'Tarif saisonnier en direct selon la période et la durée — privatisation possible avec ou sans couchage (demi-journée, journée ou nuitées).',
      slug: 'le-clos-du-petit-saint-thomas',
      stayFormats:
        'Week-ends de groupe, semaines, séminaires & événements privés',
      wellness:
        'Sauna finlandais 4 places + bain nordique extérieur 4 à 6 places au feu de bois',
    },
  ],
  rules: [
    {
      body: '30 % d’acompte à la signature du contrat de location, puis le solde de 70 % réglé 21 jours avant votre arrivée (virement bancaire ou paiement sécurisé via la réservation en ligne).',
      title: 'Acompte & règlement',
    },
    {
      body: '2 000 € par bâtisse (La Villa Arty ou L’Atelier d’Artistes), soit 4 000 € pour la privatisation complète du Clos. Chèque remis avant ou à l’arrivée, non encaissé et restitué après état des lieux.',
      title: 'Dépôt de garantie (caution)',
    },
    {
      body: 'Arrivée à partir de 15h00 (accueil personnalisé ou arrivée autonome par boîte à clés) et départ avant 10h00. Horaires aménageables sur demande lorsqu’aucun séjour n’encadre vos dates.',
      title: 'Horaires d’arrivée et de départ',
    },
    {
      body: 'La taxe de séjour ainsi que les consommations normales d’eau, de gaz et d’électricité, le Wi-Fi, les produits de bain éco-responsables et les essentiels de cuisine sont compris dans le séjour.',
      title: 'Taxe de séjour & charges incluses',
    },
    {
      body: 'Les frais de ménage de fin de séjour sont réglés lors de la réservation (un ménage supplémentaire est inclus pour tout séjour de plus de 10 jours). Le linge de lit et de toilette en coton avec lits faits à l’arrivée est proposé en option.',
      title: 'Ménage & linge en coton',
    },
    {
      body: 'Les hébergements sont strictement non-fumeurs en intérieur et les animaux ne sont pas admis. Deux parkings publics gratuits se trouvent à quelques pas dans le bourg de La Garnache.',
      title: 'Règlement & stationnement',
    },
  ],
  rulesEyebrow: 'Conditions pratiques',
  rulesHeading: 'Tout savoir avant de réserver votre séjour en Vendée',
  slugSectionEyebrow: 'Réservation, caution & services sur place',
  slugSectionHeading: 'Tarifs saisonniers et conditions de séjour',
  viewServicesLabel: 'Découvrir nos repas maison & services',
};

const EN_BOOKING_RATES: BookingRatesCatalog = {
  compareEyebrow: 'Rates, capacities & stay rules',
  compareHeading: 'Three 4-star heritage options in La Garnache, Vendée',
  compareIntro:
    'Check live seasonal availability and direct rates in the OpenPro calendar above with zero OTA commission. Our two renovated 17th-century village-centre buildings (over 400 m² around a private 150 m² enclosed patio) can be booked individually or combined for groups up to 19 guests.',
  contractLinkLabel: 'Read the full rental contract',
  directBookingNote:
    'Direct booking with no platform fees · For half-day or full-day event hire, weddings or corporate seminars, contact Magali & David Bourmaud on +33 2 51 49 05 99 or contact@leclosdupetitsaintthomas.com.',
  offers: [
    {
      bathrooms: 2,
      bedrooms: 2,
      depositEur: 2000,
      depositLabel: '€2,000 (uncashed security cheque)',
      idealFor:
        'Families, small groups of friends or wellness breaks up to 7 guests',
      maxGuests: 7,
      name: "L'Atelier d'Artistes",
      outdoorSummary:
        'Large glass roof opening onto the 150 m² enclosed patio (shared when La Villa Arty is booked separately)',
      rateSummary:
        'Live seasonal rates by dates (weekends, short stays or full weeks) — tourist tax, water, gas and electricity included.',
      slug: 'l-atelier-d-artistes',
      stayFormats: 'Weekends, short stays, weekly holidays & private hire',
      wellness:
        'Outdoor 4–6 seat wood-fired Nordic bath under the elderberry tree',
    },
    {
      bathrooms: 5,
      bedrooms: 4,
      depositEur: 2000,
      depositLabel: '€2,000 (uncashed security cheque)',
      idealFor:
        'Large families, groups of friends or retreats up to 12 guests (dining room seats up to 30)',
      maxGuests: 12,
      name: 'La Villa Arty',
      outdoorSummary:
        'Private entrance and access to the 150 m² enclosed patio with brasero and professional plancha',
      rateSummary:
        'Live seasonal rates by dates (weekends, short stays or full weeks) — tourist tax, water, gas and electricity included.',
      slug: 'la-villa-arty',
      stayFormats: 'Weekends, short stays, weekly holidays & private hire',
      wellness:
        '4-seat Finnish sauna installed in the historic bread-oven room',
    },
    {
      bathrooms: 7,
      bedrooms: 6,
      depositEur: 4000,
      depositLabel: '€4,000 (2 × €2,000 uncashed security cheques)',
      idealFor:
        'Family reunions, intimate weddings, executive seminars and large groups up to 19 sleeping guests',
      maxGuests: 19,
      name: 'Le Clos du Petit Saint Thomas (full privatisation)',
      outdoorSummary:
        'Completely private 150 m² enclosed patio with zero overlook, plancha, brasero and large garden table',
      rateSummary:
        'Live seasonal rates by dates and stay length — also available for half-day, full-day or multi-night private events.',
      slug: 'le-clos-du-petit-saint-thomas',
      stayFormats:
        'Group weekends, weekly stays, corporate seminars & private celebrations',
      wellness:
        '4-seat Finnish sauna + 4–6 seat wood-fired outdoor Nordic bath',
    },
  ],
  rules: [
    {
      body: '30% deposit upon signing the rental contract, with the remaining 70% balance due 21 days prior to arrival (bank transfer or secure online booking).',
      title: 'Deposit & payment schedule',
    },
    {
      body: '€2,000 per house (La Villa Arty or L’Atelier d’Artistes), or €4,000 for full privatisation of Le Clos. Held uncashed and returned after the end-of-stay inspection.',
      title: 'Security deposit',
    },
    {
      body: 'Check-in from 15:00 (personal welcome or autonomous keybox check-in) and check-out by 10:00. Flexible times can be arranged when there is no adjacent booking.',
      title: 'Check-in & check-out',
    },
    {
      body: 'Local tourist tax (taxe de séjour), normal water, gas and electricity utilities, Wi-Fi, eco-friendly toiletries and basic pantry staples are included in your stay.',
      title: 'Taxes & utilities included',
    },
    {
      body: 'End-of-stay cleaning fees are settled at booking (a complimentary mid-stay clean is included for stays longer than 10 days). Cotton bed and bath linen with beds made on arrival are available as an optional extra.',
      title: 'Housekeeping & cotton linen',
    },
    {
      body: 'Strictly non-smoking indoors and pets are not permitted. Two free public car parks sit steps away in La Garnache village centre.',
      title: 'House rules & parking',
    },
  ],
  rulesEyebrow: 'Practical stay details',
  rulesHeading: 'Everything to know before booking your Vendée stay',
  slugSectionEyebrow: 'Booking, deposit & on-site services',
  slugSectionHeading: 'Seasonal rates and stay conditions',
  viewServicesLabel: 'Explore homemade catering & services',
};

const FR_SERVICE_MENUS: ServicesMenuCatalog = {
  bookCta: 'Réserver votre séjour',
  categories: [
    {
      contactNote:
        'Livré sur place au Clos à 8h, 9h ou 10h · Commande obligatoire avant 12h la veille au 02 51 49 05 99.',
      groups: [
        {
          items: [
            {
              detail:
                'Pain, brioche, beurre salé, confiture, pâte à tartiner maison, fromage blanc, muesli, fruits et jus de fruits (option végétarienne).',
              name: 'Le Classique',
              priceEur: 12,
              priceLabel: '12 € / pers.',
            },
            {
              detail:
                'Pain, brioche, beurre salé, confiture, pâte à tartiner maison, fromage blanc, muesli, fruits, jus de fruits, saumon gravlax, jambon de Vendée et œufs crus à cuisiner.',
              name: 'Le Brunché',
              priceEur: 19,
              priceLabel: '19 € / pers.',
            },
          ],
          title: 'Formules petit déjeuner',
        },
      ],
      id: 'petit-dejeuner',
      intro:
        'Commencez votre matinée au calme dans le patio ou sous la verrière avec un panier petit déjeuner 100 % fait-maison par les cuisines de notre restaurant Le Petit Saint Thomas.',
      number: '05',
      provider: 'Fait maison par Le Petit Saint Thomas',
      title: 'Panier petit déjeuner',
    },
    {
      contactNote:
        'Livré sur place au Clos · Commande obligatoire avant 12h la veille (24h à l’avance pour le plateau d’huîtres) au 02 51 49 05 99.',
      groups: [
        {
          items: [
            {
              detail:
                '1 grand pot pour 6 à 8 personnes au choix : houmous mogette citron confit (végétarien), rillettes de sardine mogette, rillettes de volaille miso, effiloché d’agneau aux aromates, effiloché de poisson coriandre citron vert, ou guacamole avocat fromage blanc et herbes (végétarien).',
              name: 'Tartinades + pain suédois cumin maison',
              priceEur: 20,
              priceLabel: '20 €',
            },
            {
              detail: '1 plateau convivial pour 5 à 6 personnes.',
              name: 'Plateau de charcuterie et de fromages locaux de qualité',
              priceEur: 50,
              priceLabel: '50 €',
            },
            {
              detail:
                'Environ 30 huîtres ouvertes par nos soins, beurre aux algues maison, pain citron algues maison et condiments (commande minimum 24h à l’avance).',
              name: 'Plateau d’huîtres de Vendée',
              priceEur: 36,
              priceLabel: '36 €',
            },
            {
              detail: '1 grande salade pour 5 à 6 personnes (végétarien).',
              name: 'Salade de légumes de saison',
              priceEur: 25,
              priceLabel: '25 €',
            },
          ],
          subtitle: 'À partager autour du patio ou au salon',
          title: 'L’apéritif',
        },
        {
          items: [
            {
              detail:
                '1 cocotte pour environ 6 personnes, livrée froide avec consignes de réchauffage.',
              name: 'Rata de seiche, légumes et féculents',
              priceEur: 75,
              priceLabel: '75 €',
            },
            {
              detail:
                '1 cocotte pour environ 6 personnes, livrée froide à réchauffer sur place.',
              name: 'Sauté de veau au citron confit, olives et origan, légumes et féculents',
              priceEur: 75,
              priceLabel: '75 €',
            },
            {
              detail:
                '1 cocotte pour environ 6 personnes, livrée froide à réchauffer sur place.',
              name: 'Cuisses de canette confites, sauce teriyaki, légumes et féculents',
              priceEur: 75,
              priceLabel: '75 €',
            },
            {
              detail: '1 cocotte végétarienne pour environ 6 personnes.',
              name: 'Curry de légumes au lait de coco',
              priceEur: 36,
              priceLabel: '36 €',
            },
            {
              detail:
                '1 cocotte végétarienne vendéenne pour environ 6 personnes.',
              name: 'Cocotte de mogettes',
              priceEur: 20,
              priceLabel: '20 €',
            },
          ],
          subtitle:
            'Livrées froides au Clos, prêtes à réchauffer selon nos consignes',
          title: 'Les plats en cocotte (environ 6 personnes)',
        },
        {
          items: [
            {
              detail:
                'Produits issus de l’agriculture biologique locale : chorizo à griller bio, saucisses bio, poulet précuit mariné bio Label Rouge, poitrine de porc marinée bio, légumes marinés bio de saison et sauces maison. Livré cru à cuire sur le barbecue ou le brasero du Clos.',
              name: 'Plateau à griller plancha & barbecue bio (6 à 8 personnes)',
              priceEur: 120,
              priceLabel: '120 €',
            },
          ],
          title: 'Plancha et barbecue bio',
        },
        {
          items: [
            {
              detail:
                'Entremet avec biscuit feuilleté chocolat, ganache chocolat au lait Jivara et crémeux chocolat noir.',
              name: 'Le Parfait au chocolat Jivara',
              priceEur: 8,
              priceLabel: '8 € / part',
            },
            {
              detail:
                'Entremet avec biscuit estragon, mousse framboise pépin et coulis de framboise.',
              name: 'Le Framboise pépin',
              priceEur: 8,
              priceLabel: '8 € / part',
            },
            {
              detail:
                'Wedding cake, birthday cake, number cake ou pièce montée réalisés sur mesure pour vos célébrations.',
              name: 'Gâteau sur mesure ou pièce montée',
              priceLabel: 'Sur devis',
            },
          ],
          title: 'Le sucré (desserts maison)',
        },
      ],
      id: 'aperitifs-repas',
      intro:
        'Profitez de la table du Petit Saint Thomas (Sélection Guide Michelin) sans quitter Le Clos : apéritifs vendéens, cocottes familiales, plateaux plancha bio et pâtisseries maison livrés directement dans votre hébergement.',
      number: '06',
      provider: 'Fait maison par Le Petit Saint Thomas',
      title: 'Apéritifs, cocottes, plancha bio & desserts',
    },
    {
      contactNote:
        'Plus de 150 références de vins disponibles en cave sur demande · Livré sur place au Clos, commande avant 12h la veille au 02 51 49 05 99.',
      groups: [
        {
          items: [
            {
              name: 'Crémant de Loire Langlois-Château Brut, L’Extra',
              priceEur: 13,
              priceLabel: '13 €',
            },
            {
              name: 'Crémant de Loire Langlois-Château Brut, Réserve Rosé',
              priceEur: 19,
              priceLabel: '19 €',
            },
            {
              name: 'Champagne Bergère, Origine Brut',
              priceEur: 43,
              priceLabel: '43 €',
            },
          ],
          title: 'Bulles & Champagne',
        },
        {
          items: [
            {
              name: 'Famille Laplace, Aramis Blanc',
              priceEur: 10,
              priceLabel: '10 €',
            },
            {
              name: 'IGP Méditerranée, Le Paradou (Viognier ou Rolle)',
              priceEur: 11,
              priceLabel: '11 €',
            },
            {
              name: 'IGP Côtes Catalanes, Domaine Roc des Anges, Effet Papillon Blanc',
              priceEur: 14,
              priceLabel: '14 €',
            },
            {
              name: 'Famille Berthier, L’Instant Sauvignon',
              priceEur: 14,
              priceLabel: '14 €',
            },
            {
              name: 'AOP Fiefs Vendéens Chantonnay, La Barbinière, Les Silex',
              priceEur: 16,
              priceLabel: '16 €',
            },
            {
              name: 'AOP Côtes du Rhône, Le Clos du Caillou, Caillou Blanc',
              priceEur: 18,
              priceLabel: '18 €',
            },
          ],
          title: 'Vins blancs (sélection de cave)',
        },
        {
          items: [
            {
              name: 'Famille Laplace, Les 3 Petits Cochons Rosé',
              priceEur: 13,
              priceLabel: '13 €',
            },
            {
              name: 'AOP Côtes du Rhône, Le Clos du Caillou, Caillou Rosé',
              priceEur: 18,
              priceLabel: '18 €',
            },
            {
              name: 'Famille Laplace, Aramis Rouge',
              priceEur: 10,
              priceLabel: '10 €',
            },
            {
              name: 'IGP Méditerranée, Le Paradou (Grenache ou Cinsault)',
              priceEur: 11,
              priceLabel: '11 €',
            },
            {
              name: 'IGP Côtes Catalanes, Roc des Anges, Effet Papillon Rouge · Famille Berthier, L’Instant Pinot Noir',
              priceEur: 14,
              priceLabel: '14 €',
            },
            {
              name: 'AOP Cahors, Les Croizille, Croizillon',
              priceLabel: 'Sur demande',
            },
            {
              name: 'AOP Côtes du Rhône, Le Clos du Caillou, Caillou Rouge',
              priceEur: 18,
              priceLabel: '18 €',
            },
          ],
          title: 'Vins rosés & rouges',
        },
        {
          items: [
            {
              detail:
                'Spritz (Apérol, Saint-Germain, Limoncello), Mule (Moscow, Jamaican, London), Porn Star Martini, Punch maison, Bellini, Sex on the Beach, Cosmopolitan et créations sur demande.',
              name: 'Cocktails en jarres',
              priceEur: 4.5,
              priceLabel: '4,50 € / verre',
            },
            {
              detail:
                'Punch sans alcool, Spritz sureau sans alcool, Bora Bora, Kiwi citron vert.',
              name: 'Mocktails en jarres (sans alcool)',
              priceEur: 2.5,
              priceLabel: '2,50 € / verre',
            },
            {
              detail:
                'Citronnade, eau détox hibiscus fruits rouges menthe, passion ananas menthe, melon fraise badiane.',
              name: 'Eaux bio infusées maison (en jarres)',
              priceEur: 1.5,
              priceLabel: '1,50 € / verre',
            },
            {
              detail:
                'Eau plate ou eau pétillante 1 L en bouteille verre consigné.',
              name: 'Eaux minérales en bouteille consignée (1 L)',
              priceEur: 4,
              priceLabel: '4 €',
            },
          ],
          title: 'Cocktails, mocktails & softs',
        },
      ],
      id: 'boissons',
      intro:
        'Sélection de la cave du Petit Saint Thomas (vins vendéens Fiefs Vendéens, Loire, Rhône, Champagne) et jarres de cocktails ou infusions bio livrées prêtes à servir.',
      number: '07',
      provider: 'Cave du Petit Saint Thomas',
      title: 'Les boissons (vins, cocktails & softs)',
    },
    {
      contactNote:
        'De 2 à 18 personnes · Contactez Sarah directement au 07 87 07 95 09 pour établir un devis et réserver votre date.',
      groups: [
        {
          items: [
            {
              detail:
                '8 thèmes au choix : initiation à la dégustation, dégustation à l’aveugle, les vins vendéens, découverte d’une région viticole française, vins blancs, vins rouges, effervescents ou vins étrangers. Adaptée aux novices comme aux amateurs.',
              name: 'Dégustation commentée sur mesure au Clos (2 à 18 pers.)',
              priceEur: 30,
              priceLabel: 'À partir de 30 € / pers.',
            },
          ],
          title: 'Atelier œnologique privé',
        },
      ],
      id: 'degustation-vins',
      intro:
        'Offrez à votre groupe, votre séminaire ou votre cousinade une dégustation de vins conviviale et commentée directement dans le salon ou le patio du Clos.',
      number: '08',
      provider: 'Animée sur place par Sarah',
      title: 'Dégustation de vins à domicile',
    },
    {
      contactNote:
        'Réservation minimum 24h à l’avance · Contactez Layla au 06 48 28 57 82 pour organiser votre séance.',
      groups: [
        {
          items: [
            {
              detail:
                'Renforcement musculaire, cross training ou Pilates animés au Clos par une coach sportive diplômée.',
              name: 'Séance individuelle (1 heure)',
              priceEur: 40,
              priceLabel: '40 € / séance',
            },
            {
              detail:
                'Renforcement musculaire, cross training ou Pilates en groupe (tarif global à diviser par le nombre de participants).',
              name: 'Séance en groupe (1 heure)',
              priceEur: 55,
              priceLabel: '55 € / groupe',
            },
          ],
          title: 'Coaching sportif sur place',
        },
      ],
      id: 'cours-de-sport',
      intro:
        'Envie d’une séance énergisante dans le patio ou en intérieur pendant votre week-end ou votre séminaire ? Layla se déplace au Clos du Petit Saint Thomas.',
      number: '09',
      provider: 'Animé sur place par Layla',
      title: 'Cours de sport & Pilates à domicile',
    },
    {
      contactNote:
        'Réservation minimum 24h à l’avance · Contactez Laurence au 06 75 74 72 20 pour réserver votre créneau.',
      groups: [
        {
          items: [
            {
              detail:
                'Soin d’une heure corps entier pratiqué sur table exclusivement aux huiles biologiques : mouvements lissés enveloppants et points d’acupression ciblés pour lutter contre le stress, relâcher les tensions musculaires, améliorer le sommeil, la digestion et la circulation.',
              name: 'Massage énergétique corps entier aux huiles bio (1 heure)',
              priceEur: 65,
              priceLabel: '65 € / heure',
            },
          ],
          title: 'Soin bien-être au Clos',
        },
      ],
      id: 'massage-domicile',
      intro:
        'Prolongez les bienfaits du sauna finlandais et du bain nordique au feu de bois par un massage énergétique réalisé directement au Clos du Petit Saint Thomas.',
      number: '10',
      provider: 'Réalisé sur place par Laurence',
      title: 'Massage à domicile',
    },
  ],
  contactCta: 'Organiser un séjour ou séminaire',
  eyebrow: 'La carte complète des services à la carte',
  heading: 'Restauration maison, cave & bien-être au Clos',
  intro:
    'Retrouvez ci-dessous l’intégralité de nos cartes de prestations (petits-déjeuners, apéritifs, cocottes, plancha bio, vins, cocktails, dégustation œnologique, coaching sportif et massage) préparées avec notre restaurant partenaire Le Petit Saint Thomas et nos intervenants locaux.',
};

const EN_SERVICE_MENUS: ServicesMenuCatalog = {
  bookCta: 'Book your stay',
  categories: [
    {
      contactNote:
        'Delivered to Le Clos at 08:00, 09:00 or 10:00 · Order by 12:00 the day before on +33 2 51 49 05 99.',
      groups: [
        {
          items: [
            {
              detail:
                'Fresh bread, Vendée brioche, salted butter, jam, homemade chocolate spread, fromage blanc, muesli, seasonal fruit and fruit juice (vegetarian).',
              name: 'Le Classique',
              priceEur: 12,
              priceLabel: '€12 / guest',
            },
            {
              detail:
                'Everything in Le Classique plus homemade gravlax salmon, Vendée cured ham and farm eggs ready to cook.',
              name: 'Le Brunché',
              priceEur: 19,
              priceLabel: '€19 / guest',
            },
          ],
          title: 'Breakfast baskets',
        },
      ],
      id: 'petit-dejeuner',
      intro:
        'Start the morning peacefully on the 150 m² patio or beneath the studio glass roof with a 100% homemade breakfast basket prepared by our sister restaurant Le Petit Saint Thomas.',
      number: '05',
      provider: 'Homemade by Le Petit Saint Thomas',
      title: 'Breakfast basket',
    },
    {
      contactNote:
        'Delivered directly to Le Clos · Order by 12:00 the day before (24h notice for Vendée oysters) on +33 2 51 49 05 99.',
      groups: [
        {
          items: [
            {
              detail:
                '1 large jar for 6–8 guests — choice of Vendée mogette & preserved-lemon hummus (vegetarian), sardine-mogette rillettes, miso poultry rillettes, pulled herb lamb, coriander-lime pulled fish, or herb avocado-fromage blanc guacamole (vegetarian).',
              name: 'Homemade spreads + Swedish cumin crispbread',
              priceEur: 20,
              priceLabel: '€20',
            },
            {
              detail: '1 generous local platter serving 5–6 guests.',
              name: 'Local charcuterie & artisan cheese board',
              priceEur: 50,
              priceLabel: '€50',
            },
            {
              detail:
                'Approx. 30 freshly shucked Vendée oysters with homemade seaweed butter, homemade lemon-seaweed bread and condiments (24h notice).',
              name: 'Vendée oyster platter (~30 oysters)',
              priceEur: 36,
              priceLabel: '€36',
            },
            {
              detail: '1 large bowl for 5–6 guests (vegetarian).',
              name: 'Seasonal vegetable salad',
              priceEur: 25,
              priceLabel: '€25',
            },
          ],
          subtitle: 'Ready to share on the patio or in the living room',
          title: 'Aperitifs & platters',
        },
        {
          items: [
            {
              detail:
                '1 casserole for approx. 6 guests, delivered chilled with reheating notes.',
              name: 'Cuttlefish rata with vegetables & starch',
              priceEur: 75,
              priceLabel: '€75',
            },
            {
              detail:
                '1 casserole for approx. 6 guests, delivered chilled to reheat on site.',
              name: 'Veal sauté with preserved lemon, olives & oregano',
              priceEur: 75,
              priceLabel: '€75',
            },
            {
              detail:
                '1 casserole for approx. 6 guests, delivered chilled to reheat on site.',
              name: 'Confit duck legs with teriyaki glaze, vegetables & starch',
              priceEur: 75,
              priceLabel: '€75',
            },
            {
              detail: '1 vegetarian casserole for approx. 6 guests.',
              name: 'Coconut-milk seasonal vegetable curry',
              priceEur: 36,
              priceLabel: '€36',
            },
            {
              detail:
                '1 traditional Vendée vegetarian white-bean casserole for approx. 6 guests.',
              name: 'Vendée mogettes casserole',
              priceEur: 20,
              priceLabel: '€20',
            },
          ],
          subtitle:
            'Delivered chilled to Le Clos with simple reheating guidelines',
          title: 'Slow-cooked cocottes (approx. 6 guests)',
        },
        {
          items: [
            {
              detail:
                'Local organic produce: organic grilling chorizo, organic sausages, marinated Label Rouge organic chicken, marinated organic pork belly, seasonal organic marinated vegetables and homemade sauces. Delivered raw to grill on Le Clos’s plancha or brasero.',
              name: 'Organic plancha & barbecue grill platter (6–8 guests)',
              priceEur: 120,
              priceLabel: '€120',
            },
          ],
          title: 'Organic plancha & barbecue',
        },
        {
          items: [
            {
              detail:
                'Crisp chocolate biscuit, Jivara milk-chocolate ganache and dark-chocolate crémeux.',
              name: 'Jivara chocolate parfait',
              priceEur: 8,
              priceLabel: '€8 / slice',
            },
            {
              detail:
                'Tarragon biscuit, raspberry mousse and raspberry coulis.',
              name: 'Raspberry-tarragon entremet',
              priceEur: 8,
              priceLabel: '€8 / slice',
            },
            {
              detail:
                'Bespoke wedding cake, birthday cake, number cake or traditional pièce montée.',
              name: 'Custom celebration cake or pièce montée',
              priceLabel: 'On quote',
            },
          ],
          title: 'Homemade desserts',
        },
      ],
      id: 'aperitifs-repas',
      intro:
        'Enjoy MICHELIN Guide-selected cooking by Le Petit Saint Thomas without leaving Le Clos: Vendée aperitif boards, slow-cooked family cocottes, organic plancha platters and homemade pastries delivered to your gîte.',
      number: '06',
      provider: 'Homemade by Le Petit Saint Thomas',
      title: 'Aperitifs, cocottes, organic plancha & desserts',
    },
    {
      contactNote:
        'Over 150 cellar wine references available on request · Delivered to Le Clos, order by 12:00 the day before on +33 2 51 49 05 99.',
      groups: [
        {
          items: [
            {
              name: 'Crémant de Loire Langlois-Château Brut, L’Extra',
              priceEur: 13,
              priceLabel: '€13',
            },
            {
              name: 'Crémant de Loire Langlois-Château Brut, Réserve Rosé',
              priceEur: 19,
              priceLabel: '€19',
            },
            {
              name: 'Champagne Bergère, Origine Brut',
              priceEur: 43,
              priceLabel: '€43',
            },
          ],
          title: 'Sparkling & Champagne',
        },
        {
          items: [
            {
              name: 'Famille Laplace, Aramis Blanc',
              priceEur: 10,
              priceLabel: '€10',
            },
            {
              name: 'IGP Méditerranée, Le Paradou (Viognier or Rolle)',
              priceEur: 11,
              priceLabel: '€11',
            },
            {
              name: 'IGP Côtes Catalanes, Domaine Roc des Anges, Effet Papillon Blanc',
              priceEur: 14,
              priceLabel: '€14',
            },
            {
              name: 'Famille Berthier, L’Instant Sauvignon',
              priceEur: 14,
              priceLabel: '€14',
            },
            {
              name: 'AOP Fiefs Vendéens Chantonnay, La Barbinière, Les Silex',
              priceEur: 16,
              priceLabel: '€16',
            },
            {
              name: 'AOP Côtes du Rhône, Le Clos du Caillou, Caillou Blanc',
              priceEur: 18,
              priceLabel: '€18',
            },
          ],
          title: 'White wines (cellar selection)',
        },
        {
          items: [
            {
              name: 'Famille Laplace, Les 3 Petits Cochons Rosé',
              priceEur: 13,
              priceLabel: '€13',
            },
            {
              name: 'AOP Côtes du Rhône, Le Clos du Caillou, Caillou Rosé',
              priceEur: 18,
              priceLabel: '€18',
            },
            {
              name: 'Famille Laplace, Aramis Rouge',
              priceEur: 10,
              priceLabel: '€10',
            },
            {
              name: 'IGP Méditerranée, Le Paradou (Grenache or Cinsault)',
              priceEur: 11,
              priceLabel: '€11',
            },
            {
              name: 'IGP Côtes Catalanes, Roc des Anges, Effet Papillon Rouge · Famille Berthier, L’Instant Pinot Noir',
              priceEur: 14,
              priceLabel: '€14',
            },
            {
              name: 'AOP Cahors, Les Croizille, Croizillon',
              priceLabel: 'On request',
            },
            {
              name: 'AOP Côtes du Rhône, Le Clos du Caillou, Caillou Rouge',
              priceEur: 18,
              priceLabel: '€18',
            },
          ],
          title: 'Rosé & red wines',
        },
        {
          items: [
            {
              detail:
                'Spritz (Aperol, St-Germain, Limoncello), Mule (Moscow, Jamaican, London), Porn Star Martini, House Punch, Bellini, Sex on the Beach, Cosmopolitan and bespoke mixes.',
              name: 'Ready-to-pour cocktails (in jars)',
              priceEur: 4.5,
              priceLabel: '€4.50 / glass',
            },
            {
              detail:
                'Alcohol-free punch, elderflower zero-proof spritz, Bora Bora, kiwi-lime.',
              name: 'Mocktails (in jars, alcohol-free)',
              priceEur: 2.5,
              priceLabel: '€2.50 / glass',
            },
            {
              detail:
                'Fresh lemonade, hibiscus-berry-mint detox water, passion-pineapple-mint, melon-strawberry-star anise.',
              name: 'Homemade organic infused waters (in jars)',
              priceEur: 1.5,
              priceLabel: '€1.50 / glass',
            },
            {
              detail: 'Still or sparkling 1 L returnable glass bottle.',
              name: 'Returnable glass water bottle (1 L)',
              priceEur: 4,
              priceLabel: '€4',
            },
          ],
          title: 'Cocktails, mocktails & soft drinks',
        },
      ],
      id: 'boissons',
      intro:
        'Wines from Le Petit Saint Thomas’s cellar (including Fiefs Vendéens, Loire, Rhône and Champagne) plus ready-to-serve cocktail jars and organic infusions.',
      number: '07',
      provider: 'Le Petit Saint Thomas Wine Cellar',
      title: 'Drinks (wines, cocktails & softs)',
    },
    {
      contactNote:
        'For 2 to 18 guests · Contact Sarah directly on +33 7 87 07 95 09 for a bespoke quote and booking.',
      groups: [
        {
          items: [
            {
              detail:
                '8 bespoke themes: tasting introduction, blind tasting, Vendée wines, exploring a French wine region, white wines, red wines, sparkling wines or international wines — tailored to beginners and enthusiasts alike.',
              name: 'Guided private wine tasting at Le Clos (2–18 guests)',
              priceEur: 30,
              priceLabel: 'From €30 / guest',
            },
          ],
          title: 'Private wine tasting workshop',
        },
      ],
      id: 'degustation-vins',
      intro:
        'Host a private guided wine tasting right in the living room or patio of Le Clos — ideal for family gatherings, celebrations or corporate retreats.',
      number: '08',
      provider: 'Hosted on site by Sarah',
      title: 'Private wine tasting',
    },
    {
      contactNote:
        'Minimum 24h advance booking · Contact Layla on +33 6 48 28 57 82 to schedule your session.',
      groups: [
        {
          items: [
            {
              detail:
                'Strength training, cross training or Pilates led on site by a certified personal trainer.',
              name: 'Solo coaching session (1 hour)',
              priceEur: 40,
              priceLabel: '€40 / session',
            },
            {
              detail:
                'Strength training, cross training or Pilates for groups (flat fee split among participants).',
              name: 'Group coaching session (1 hour)',
              priceEur: 55,
              priceLabel: '€55 / group',
            },
          ],
          title: 'On-site fitness coaching',
        },
      ],
      id: 'cours-de-sport',
      intro:
        'Enjoy an energising private workout in the patio or indoors during your stay or seminar — Layla comes directly to Le Clos du Petit Saint Thomas.',
      number: '09',
      provider: 'Led on site by Layla',
      title: 'In-home fitness & Pilates coaching',
    },
    {
      contactNote:
        'Minimum 24h advance booking · Contact Laurence on +33 6 75 74 72 20 to book your slot.',
      groups: [
        {
          items: [
            {
              detail:
                'One-hour full-body massage on a treatment table using exclusively organic oils: enveloping strokes and targeted acupressure points to relieve stress, ease muscle tension, support sleep, digestion and circulation.',
              name: 'Full-body organic-oil energetic massage (1 hour)',
              priceEur: 65,
              priceLabel: '€65 / hour',
            },
          ],
          title: 'On-site wellness treatment',
        },
      ],
      id: 'massage-domicile',
      intro:
        'Pair our Finnish sauna and wood-fired Nordic bath with a relaxing one-hour full-body energetic massage right inside Le Clos du Petit Saint Thomas.',
      number: '10',
      provider: 'Performed on site by Laurence',
      title: 'In-home massage',
    },
  ],
  contactCta: 'Plan a stay or seminar',
  eyebrow: 'Complete à-la-carte services menu',
  heading: 'Homemade catering, wine cellar & wellness at Le Clos',
  intro:
    'Browse our complete range of on-site services in full text — homemade breakfast baskets, Vendée aperitifs, slow-cooked cocottes, organic plancha platters, cellar wines, cocktails, guided wine tastings, fitness coaching and in-home massages.',
};

export const getBookingRatesData = (locale: string): BookingRatesCatalog =>
  locale === 'en' ? EN_BOOKING_RATES : FR_BOOKING_RATES;

export const getServicesMenuData = (locale: string): ServicesMenuCatalog =>
  locale === 'en' ? EN_SERVICE_MENUS : FR_SERVICE_MENUS;
