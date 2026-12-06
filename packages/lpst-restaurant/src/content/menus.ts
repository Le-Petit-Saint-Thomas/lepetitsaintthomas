// Single source of truth for the server-rendered seasonal restaurant & takeaway
// menus (FR + EN). Feeds both the semantic HTML catalogs on /menu and /takeaway
// and the Schema.org Menu / MenuSection / MenuItem JSON-LD graphs so crawlers
// and AI search index every course, dish, price, and local producer without JS.

export interface MenuDish {
  readonly description?: string;
  readonly name: string;
  readonly price?: number;
  readonly priceLabel?: string;
}

export interface MenuCourseSection {
  readonly description?: string;
  readonly items: readonly MenuDish[];
  readonly name: string;
  readonly note?: string;
  readonly price?: number;
  readonly priceLabel?: string;
}

export interface LocalProducer {
  readonly location: string;
  readonly name: string;
  readonly specialty: string;
}

export interface RestaurantMenuCatalog {
  readonly aLaCarteEyebrow: string;
  readonly aLaCarteHeading: string;
  readonly aLaCarteSections: readonly MenuCourseSection[];
  readonly allergensBody: string;
  readonly allergensHeading: string;
  readonly bookingCta: string;
  readonly dietaryNote: string;
  readonly giftBoxCta: string;
  readonly introBody: string;
  readonly introEyebrow: string;
  readonly introHeading: string;
  readonly paymentsHeading: string;
  readonly paymentsItems: readonly string[];
  readonly pricePolicyNote: string;
  readonly producersEyebrow: string;
  readonly producersHeading: string;
  readonly producersIntro: string;
  readonly producers: readonly LocalProducer[];
  readonly setMenusEyebrow: string;
  readonly setMenusHeading: string;
  readonly setMenus: readonly MenuCourseSection[];
  readonly takeawayLinkCta: string;
}

export interface TakeawayMenuCatalog {
  readonly bookingCta: string;
  readonly dietaryNote: string;
  readonly festiveEyebrow: string;
  readonly festiveHeading: string;
  readonly festiveNote: string;
  readonly festiveSections: readonly MenuCourseSection[];
  readonly howToOrderEyebrow: string;
  readonly howToOrderHeading: string;
  readonly howToOrderSteps: readonly {
    readonly body: string;
    readonly title: string;
  }[];
  readonly introBody: string;
  readonly introEyebrow: string;
  readonly introHeading: string;
  readonly leClosNote: string;
  readonly menuLinkCta: string;
  readonly regularEyebrow: string;
  readonly regularHeading: string;
  readonly regularSections: readonly MenuCourseSection[];
}

const FR_RESTAURANT_MENU: RestaurantMenuCatalog = {
  aLaCarteEyebrow: 'À la carte',
  aLaCarteHeading: 'Entrées, plats, fromages & desserts de saison',
  aLaCarteSections: [
    {
      items: [
        {
          name: 'Entrée du Menu Petit Saint Thomas',
          price: 17,
          priceLabel: '17,00 €',
        },
        {
          description:
            'Textures de panais, hollandaise kalamanzi, feuilletée au pavot, éclats de châtaignes',
          name: 'Saint-Jacques snackées',
          price: 23.5,
          priceLabel: '23,50 €',
        },
        {
          description:
            'Pâté en croûte autour de la volaille et du foie gras, poireaux pickles, oignons grelot, citron noir',
          name: 'Oreiller Belle Aurore',
          price: 22.5,
          priceLabel: '22,50 €',
        },
        {
          description:
            'Croustillant de bardes, crémeux curry coco, vinaigrette passion',
          name: 'Saint-Jacques',
          price: 27.5,
          priceLabel: '27,50 €',
        },
      ],
      name: 'Entrées',
    },
    {
      items: [
        {
          name: 'Poisson ou viande du Menu Petit Saint Thomas',
          price: 22,
          priceLabel: '22,00 €',
        },
        {
          description:
            'Cuissot, épaule et poitrine, monochrome de légumes aux airelles, jus aux baies de genièvre',
          name: 'Sanglier retour de chasse de Sologne',
          price: 25,
          priceLabel: '25,00 €',
        },
        {
          description:
            'Beurre de corail aux herbes, chou farci, crème de courge au jus de bardes de Saint-Jacques',
          name: 'Merlu de nos côtes',
          price: 25,
          priceLabel: '25,00 €',
        },
        {
          description:
            'Pressé de pommes de terre aux herbes sèches, légumes rôtis, beurre de champignons',
          name: 'Pièce de bœuf française roulée au jambon',
          price: 26.5,
          priceLabel: '26,50 €',
        },
        {
          description:
            'Blettes roulées, Saint-Jacques chimichurri, cuisse confite, toast pépite foie gras, jus à la vanille',
          name: 'Demi-pigeonneau',
          price: 29.5,
          priceLabel: '29,50 €',
        },
      ],
      name: 'Plats',
    },
    {
      items: [
        {
          description: 'Sélection de 3 fromages affinés, salade de mesclun',
          name: 'Assiette de fromages (3 pièces)',
          price: 10,
          priceLabel: '10,00 €',
        },
        {
          description:
            'Mizotte vendéenne fondue au cumin, gel poire coing, salade de mesclun',
          name: '« Fion » mizotte fondue au cumin',
          price: 8.5,
          priceLabel: '8,50 €',
        },
      ],
      name: 'Fromages',
    },
    {
      items: [
        {
          name: 'Assiette de desserts',
          price: 14.5,
          priceLabel: '14,50 €',
        },
        {
          name: 'Symphonie de sorbets maison',
          price: 13,
          priceLabel: '13,00 €',
        },
        {
          name: 'Dessert du Menu Petit Saint Thomas',
          price: 13,
          priceLabel: '13,00 €',
        },
        {
          description:
            'Praliné cacahuète sarrasin, ganache montée chocolat noir cardamome, crème glacée café',
          name: 'Biscuit chocolat Valrhona',
          price: 13.5,
          priceLabel: '13,50 €',
        },
        {
          description:
            'Ananas confit, marmelade rhum vanille, sorbet exotique, gel galanga, siphon vanillé',
          name: 'Finger coco ananas confit',
          price: 13.5,
          priceLabel: '13,50 €',
        },
        {
          description:
            'Gel vodka hibiscus, crème glacée vanille, sorbet groseille',
          name: 'Omelette finlandaise',
          price: 13.5,
          priceLabel: '13,50 €',
        },
        {
          description:
            'Spécialité locale revisitée, crème glacée vanille, caramel au beurre salé',
          name: 'Bousât maraîchin',
          price: 14,
          priceLabel: '14,00 €',
        },
      ],
      name: 'Desserts',
    },
  ],
  allergensBody:
    'Certains de nos plats peuvent contenir un ou plusieurs des allergènes suivants : céréales contenant du gluten (blé, seigle, orge, avoine…), crustacés, œufs, poissons, arachide, soja, lait (y compris le lactose), fruits à coque, céleri, moutarde, graines de sésame, anhydride sulfureux et sulfites, lupin et mollusques.',
  allergensHeading: 'Allergies, régimes & informations pratiques',
  bookingCta: 'Réserver une table',
  dietaryNote:
    'N’hésitez pas à mentionner une allergie, une intolérance ou un régime végétarien dès la réservation : le chef David Bourmaud et sa brigade feront leur maximum pour adapter le plat à votre convenance.',
  giftBoxCta: 'Offrir un coffret cadeau',
  introBody:
    'Au Petit Saint Thomas à La Garnache (à 6 minutes de Challans et 30 minutes de Noirmoutier), tous nos plats sont 100 % fait-maison, élaborés sur place à partir de produits bruts, frais et locaux. Notre carte imprimée évolue au rythme des saisons et des arrivages des criées vendéennes ; vous en retrouvez ci-dessous le détail complet en lecture directe ainsi que dans la visionneuse PDF ci-dessus.',
  introEyebrow: 'Sélection Guide Michelin · Maître Restaurateur · Vendée',
  introHeading: 'La carte de saison en lecture complète',
  paymentsHeading: 'Moyens de paiement acceptés',
  paymentsItems: [
    'Carte bancaire (sauf American Express et Diners Club)',
    'Chèque et virement bancaire',
    'Espèces',
    'Chèques-Vacances (ANCV)',
    'Carte titre-restaurant dans la limite de 25 € par table',
  ],
  pricePolicyNote:
    'Tous nos prix sont nets et service compris. Les boissons ne sont pas comprises dans les prix des menus. Tout changement sur les menus entraîne une facturation à la carte. Ouvert du mercredi au samedi (12h15–13h45 & 19h30–21h00) et le dimanche midi (12h15–13h45).',
  producers: [
    {
      location: 'La Garnache (Bio et Avenir)',
      name: 'Famille Abillard',
      specialty: 'Légumes biologiques de saison',
    },
    {
      location: 'Challans',
      name: 'Le P’tit Marché Esnov',
      specialty: 'Légumes rares, pousses et herbes aromatiques',
    },
    {
      location: 'Challans',
      name: 'Le Marché de Challans',
      specialty: 'Produits fermiers et maraîchers du terroir',
    },
    {
      location: 'Nord-Ouest Vendée',
      name: 'Filières Biodiversité Maraîchine',
      specialty: 'Élevages et cultures durables du Marais Breton',
    },
    {
      location: 'Le Perrier',
      name: 'Valérie et Gérald Gaborit',
      specialty: 'Fruits et légumes de plein champ',
    },
    {
      location: 'Vendée Atlantique',
      name: 'Criée des Sables-d’Olonne & Saint-Gilles-Croix-de-Vie',
      specialty:
        'Poissons sauvages, Saint-Jacques et crustacés de pêche côtière',
    },
    {
      location: 'L’Époids (Bouin)',
      name: 'Aurélien Péaud',
      specialty: 'Huîtres fines claires de Vendée Atlantique',
    },
    {
      location: 'Nord-Ouest Vendée',
      name: 'Nico',
      specialty: 'Œufs biologiques fermiers',
    },
  ],
  producersEyebrow: 'Circuits courts en Vendée',
  producersHeading: 'Nos producteurs locaux, au fil des saisons',
  producersIntro:
    'Notre titre de Maître Restaurateur repose sur des partenariats fidèles avec les maraîchers, ostréiculteurs, éleveurs et criées du Nord-Ouest vendéen.',
  setMenus: [
    {
      description:
        'Trois temps terre et mer signés David Bourmaud, servi pour l’ensemble de la table uniquement.',
      items: [
        {
          description:
            'Croustillant de bardes, crémeux curry coco, vinaigrette passion',
          name: 'Saint-Jacques',
        },
        {
          description:
            'Blettes roulées, Saint-Jacques chimichurri, cuisse confite, toast pépite foie gras, jus à la vanille',
          name: 'Demi-pigeonneau',
        },
        {
          description:
            'Gel vodka hibiscus, crème glacée vanille, sorbet groseille',
          name: 'Omelette finlandaise',
        },
      ],
      name: 'Menu Terre Mer',
      note: 'Menu servi pour l’ensemble de la table uniquement.',
      price: 63,
      priceLabel: '63,00 €',
    },
    {
      description:
        'Parcours gastronomique en cinq services au gré de l’inspiration du chef, servi pour l’ensemble de la table uniquement.',
      items: [
        { name: 'Entrée de saison' },
        { name: 'Poisson des criées vendéennes' },
        { name: 'Viande du moment' },
        { name: 'Fromages affinés ou spécialité vendéenne' },
        { name: 'Dessert maison' },
      ],
      name: 'Menu Découverte',
      note: 'Menu servi pour l’ensemble de la table uniquement.',
      price: 60,
      priceLabel: '60,00 €',
    },
    {
      description:
        'Entrée, plat et dessert au choix parmi nos créations de saison ; fromages en supplément (+8,00 € les 3 pièces ou « Fion » mizotte fondue au cumin +7,00 €).',
      items: [
        {
          description:
            'Pâté en croûte autour de la volaille et du foie gras, poireaux pickles, oignons grelot, citron noir — ou Saint-Jacques snackées, textures de panais, hollandaise kalamanzi, feuilletée au pavot, éclats de châtaignes',
          name: 'Entrée au choix : Oreiller Belle Aurore ou Saint-Jacques snackées',
        },
        {
          description:
            'Sanglier retour de chasse de Sologne (cuissot, épaule, poitrine), monochrome de légumes aux airelles, jus aux baies de genièvre — ou Merlu, beurre de corail aux herbes, chou farci, crème de courge au jus de bardes de Saint-Jacques',
          name: 'Plat au choix : Sanglier de Sologne ou Merlu',
        },
        {
          description:
            'Biscuit chocolat Valrhona, praliné cacahuète sarrasin, ganache montée chocolat noir cardamome, crème glacée café — ou Finger coco ananas confit, marmelade rhum vanille, sorbet exotique, gel galanga, siphon vanillé',
          name: 'Dessert au choix : Biscuit chocolat Valrhona ou Finger coco',
        },
      ],
      name: 'Menu Maraîchin',
      note: 'Option fromages (3 pièces) +8,00 € ou « Fion » mizotte fondue au cumin +7,00 €.',
      price: 50,
      priceLabel: '50,00 €',
    },
    {
      description:
        'Notre menu signature en trois plats, renouvelé selon le marché du moment.',
      items: [
        {
          description:
            'Crème de cèpes au marsala, duxelles de légumes, huile de poireaux',
          name: 'Œuf bio poché',
        },
        {
          description:
            'Pressé de pommes de terre, oignons farcis et chou pak-choï',
          name: 'Porchetta de cochon bio',
        },
        {
          description:
            'Crémeux agrumes, marmelade poire ananas à l’estragon, sorbet mandarine',
          name: 'Baba rhum orange',
        },
      ],
      name: 'Menu Petit Saint Thomas',
      price: 35,
      priceLabel: '35,00 €',
    },
    {
      description:
        'Formule déjeuner du mercredi au vendredi midi : Entrée + Plat ou Plat + Dessert du Menu Petit Saint Thomas.',
      items: [
        {
          name: 'Entrée + Plat ou Plat + Dessert du Menu Petit Saint Thomas',
        },
        {
          name: 'Option Café dégustation (+10,00 €)',
          price: 10,
          priceLabel: '+10,00 €',
        },
      ],
      name: 'Menu Business',
      note: 'Servi uniquement le midi en semaine (mercredi, jeudi, vendredi).',
      price: 25,
      priceLabel: '25,00 €',
    },
    {
      description:
        'Pour les jeunes gourmets de moins de 10 ans (au-delà, choix à la carte).',
      items: [
        {
          description: 'Servis avec pommes de terre sautées maison',
          name: 'Pièce de bœuf français ou Poisson du jour',
        },
        {
          name: 'Fondant au chocolat, glace vanille ou 2 boules de glace maison',
        },
      ],
      name: 'Menu Enfant',
      note: 'Servi uniquement pour les moins de 10 ans.',
      price: 17,
      priceLabel: '17,00 €',
    },
  ],
  setMenusEyebrow: 'Menus gastronomiques',
  setMenusHeading: 'Nos menus de 25 € à 63 €',
  takeawayLinkCta: 'Voir la carte à emporter',
};

const EN_RESTAURANT_MENU: RestaurantMenuCatalog = {
  aLaCarteEyebrow: 'À la carte',
  aLaCarteHeading: 'Seasonal starters, mains, cheeses & desserts',
  aLaCarteSections: [
    {
      items: [
        {
          name: 'Starter from the Menu Petit Saint Thomas',
          price: 17,
          priceLabel: '€17.00',
        },
        {
          description:
            'Parsnip textures, calamansi hollandaise, poppy-seed puff pastry, roasted chestnuts',
          name: 'Seared scallops',
          price: 23.5,
          priceLabel: '€23.50',
        },
        {
          description:
            'Poultry and foie gras pâté en croûte, pickled leeks, pearl onions, black lemon',
          name: 'Oreiller Belle Aurore',
          price: 22.5,
          priceLabel: '€22.50',
        },
        {
          description:
            'Crispy scallop trimmings, coconut-curry cream, passion-fruit vinaigrette',
          name: 'Scallops Terre & Mer',
          price: 27.5,
          priceLabel: '€27.50',
        },
      ],
      name: 'Starters',
    },
    {
      items: [
        {
          name: 'Fish or meat dish from the Menu Petit Saint Thomas',
          price: 22,
          priceLabel: '€22.00',
        },
        {
          description:
            'Haunch, shoulder and belly, cranberry-glazed vegetables, juniper-berry jus',
          name: 'Wild boar from Sologne',
          price: 25,
          priceLabel: '€25.00',
        },
        {
          description:
            'Herb coral butter, stuffed cabbage, squash cream with scallop-trimming jus',
          name: 'Atlantic hake',
          price: 25,
          priceLabel: '€25.00',
        },
        {
          description:
            'Herb-pressed potatoes, roasted seasonal vegetables, mushroom butter',
          name: 'French beef cut rolled in ham',
          price: 26.5,
          priceLabel: '€26.50',
        },
        {
          description:
            'Rolled chard, chimichurri scallop, confit leg, foie gras toast, vanilla jus',
          name: 'Half squab pigeon',
          price: 29.5,
          priceLabel: '€29.50',
        },
      ],
      name: 'Main courses',
    },
    {
      items: [
        {
          description: 'Selection of 3 ripened cheeses, mesclun salad',
          name: 'Cheese plate (3 cheeses)',
          price: 10,
          priceLabel: '€10.00',
        },
        {
          description:
            'Melted Vendée Mizotte cheese with cumin, pear-quince gel, mesclun salad',
          name: '“Fion” melted Mizotte cheese',
          price: 8.5,
          priceLabel: '€8.50',
        },
      ],
      name: 'Cheeses',
    },
    {
      items: [
        {
          name: 'Assorted tasting dessert plate',
          price: 14.5,
          priceLabel: '€14.50',
        },
        {
          name: 'Symphony of homemade sorbets',
          price: 13,
          priceLabel: '€13.00',
        },
        {
          name: 'Dessert from the Menu Petit Saint Thomas',
          price: 13,
          priceLabel: '€13.00',
        },
        {
          description:
            'Peanut-buckwheat praline, cardamom dark-chocolate whipped ganache, coffee ice cream',
          name: 'Valrhona chocolate biscuit',
          price: 13.5,
          priceLabel: '€13.50',
        },
        {
          description:
            'Candied pineapple, rum-vanilla marmalade, exotic sorbet, galangal gel, vanilla foam',
          name: 'Coconut & candied pineapple finger',
          price: 13.5,
          priceLabel: '€13.50',
        },
        {
          description:
            'Vodka-hibiscus gel, vanilla ice cream, redcurrant sorbet',
          name: 'Finnish baked Alaska (Omelette finlandaise)',
          price: 13.5,
          priceLabel: '€13.50',
        },
        {
          description:
            'Revisited Vendée marshland specialty, vanilla ice cream, salted-butter caramel',
          name: 'Bousât maraîchin',
          price: 14,
          priceLabel: '€14.00',
        },
      ],
      name: 'Desserts',
    },
  ],
  allergensBody:
    'Some dishes may contain one or more of the following allergens: gluten-containing cereals (wheat, rye, barley, oats), crustaceans, eggs, fish, peanuts, soy, milk (including lactose), tree nuts, celery, mustard, sesame seeds, sulphites, lupin and molluscs.',
  allergensHeading: 'Allergies, dietary needs & practical details',
  bookingCta: 'Book a table',
  dietaryNote:
    'Please inform us of any allergy, intolerance or vegetarian preference when booking: Chef David Bourmaud and his kitchen brigade will gladly adapt your dish whenever possible.',
  giftBoxCta: 'Gift a dining voucher',
  introBody:
    'At Le Petit Saint Thomas in La Garnache (6 minutes from Challans and 30 minutes from Île de Noirmoutier), every dish is 100% homemade on site from fresh, raw Vendée produce. Our printed menu evolves with the seasons and Atlantic fish auctions; read every set menu, à la carte dish, price and local supplier directly below alongside the PDF viewer above.',
  introEyebrow: 'MICHELIN Guide Selected · Maître Restaurateur · Vendée',
  introHeading: 'The complete seasonal menu',
  paymentsHeading: 'Accepted payment methods',
  paymentsItems: [
    'Credit and debit cards (except American Express and Diners Club)',
    'Cheque and bank transfer',
    'Cash',
    'Chèques-Vacances (ANCV)',
    'French meal vouchers up to €25 per table',
  ],
  pricePolicyNote:
    'All prices are net and include service. Beverages are not included in set-menu prices. Any substitution within a set menu is charged at à la carte rates. Open Wednesday to Saturday (12:15–13:45 & 19:30–21:00) and Sunday lunch (12:15–13:45).',
  producers: [
    {
      location: 'La Garnache (Bio et Avenir)',
      name: 'Famille Abillard',
      specialty: 'Seasonal organic vegetables',
    },
    {
      location: 'Challans',
      name: 'Le P’tit Marché Esnov',
      specialty: 'Rare heirloom vegetables and fresh herbs',
    },
    {
      location: 'Challans',
      name: 'Challans Market',
      specialty: 'Local Vendée farm and market produce',
    },
    {
      location: 'North-West Vendée',
      name: 'Filières Biodiversité Maraîchine',
      specialty: 'Sustainable Marais Breton farming & livestock',
    },
    {
      location: 'Le Perrier',
      name: 'Valérie & Gérald Gaborit',
      specialty: 'Field-grown Vendée fruits and vegetables',
    },
    {
      location: 'Vendée Atlantic Coast',
      name: 'Les Sables-d’Olonne & Saint-Gilles-Croix-de-Vie Fish Auctions',
      specialty: 'Wild coastal fish, scallops and shellfish',
    },
    {
      location: 'L’Époids (Bouin)',
      name: 'Aurélien Péaud',
      specialty: 'Vendée Atlantique fine-claire oysters',
    },
    {
      location: 'North-West Vendée',
      name: 'Nico',
      specialty: 'Organic free-range farm eggs',
    },
  ],
  producersEyebrow: 'Vendée short supply chains',
  producersHeading: 'Our local producers through the seasons',
  producersIntro:
    'Our Maître Restaurateur kitchen is built on long-standing partnerships with organic market gardeners, oyster farmers and coastal fish auctions across North-West Vendée.',
  setMenus: [
    {
      description:
        'Three-course surf-and-turf tasting menu by David Bourmaud, served for the whole table only.',
      items: [
        {
          description:
            'Crispy scallop trimmings, coconut-curry cream, passion-fruit vinaigrette',
          name: 'Scallops',
        },
        {
          description:
            'Rolled chard, chimichurri scallop, confit leg, foie gras toast, vanilla jus',
          name: 'Half squab pigeon',
        },
        {
          description:
            'Vodka-hibiscus gel, vanilla ice cream, redcurrant sorbet',
          name: 'Finnish baked Alaska (Omelette finlandaise)',
        },
      ],
      name: 'Menu Terre Mer',
      note: 'Served for the whole table only.',
      price: 63,
      priceLabel: '€63.00',
    },
    {
      description:
        'Five-course chef’s discovery menu inspired by the day’s market arrivals, served for the whole table only.',
      items: [
        { name: 'Seasonal starter' },
        { name: 'Vendée Atlantic fish course' },
        { name: 'Seasonal meat course' },
        { name: 'Ripened cheeses or Vendée specialty' },
        { name: 'Homemade dessert' },
      ],
      name: 'Menu Découverte',
      note: 'Served for the whole table only.',
      price: 60,
      priceLabel: '€60.00',
    },
    {
      description:
        'Choice of seasonal starter, main course and dessert; optional cheese course (+€8.00 for 3 cheeses or melted Mizotte cheese “Fion” +€7.00).',
      items: [
        {
          description:
            'Oreiller Belle Aurore (poultry & foie gras pâté en croûte, pickled leeks, black lemon) or Seared scallops with parsnip textures, calamansi hollandaise and chestnuts',
          name: 'Choice of starter: Oreiller Belle Aurore or Seared scallops',
        },
        {
          description:
            'Wild boar from Sologne (haunch, shoulder, belly, cranberry vegetables, juniper jus) or Atlantic hake with herb coral butter, stuffed cabbage and squash cream',
          name: 'Choice of main: Sologne wild boar or Atlantic hake',
        },
        {
          description:
            'Valrhona chocolate biscuit with peanut-buckwheat praline and coffee ice cream, or Coconut & candied pineapple finger with exotic sorbet',
          name: 'Choice of dessert: Valrhona chocolate biscuit or Coconut finger',
        },
      ],
      name: 'Menu Maraîchin',
      note: 'Optional 3-cheese plate +€8.00 or “Fion” melted Mizotte cheese +€7.00.',
      price: 50,
      priceLabel: '€50.00',
    },
    {
      description:
        'Our signature three-course seasonal menu, refreshed regularly with the market.',
      items: [
        {
          description:
            'Porcini cream with Marsala, vegetable duxelles, leek oil',
          name: 'Poached organic egg',
        },
        {
          description: 'Pressed potatoes, stuffed onions and pak choi',
          name: 'Organic pork porchetta',
        },
        {
          description:
            'Citrus cream, tarragon pear-pineapple marmalade, mandarin sorbet',
          name: 'Rum & orange baba',
        },
      ],
      name: 'Menu Petit Saint Thomas',
      price: 35,
      priceLabel: '€35.00',
    },
    {
      description:
        'Weekday lunch formula (Wednesday, Thursday, Friday): Starter + Main or Main + Dessert from the Menu Petit Saint Thomas.',
      items: [
        {
          name: 'Starter + Main or Main + Dessert from the Menu Petit Saint Thomas',
        },
        {
          name: 'Tasting coffee with sweet bites (+€10.00)',
          price: 10,
          priceLabel: '+€10.00',
        },
      ],
      name: 'Business Lunch Menu',
      note: 'Served weekday lunches only (Wednesday, Thursday, Friday).',
      price: 25,
      priceLabel: '€25.00',
    },
    {
      description:
        'For young guests under 10 years old (à la carte selection above age 10).',
      items: [
        {
          description: 'Served with homemade sautéed potatoes',
          name: 'French beef cut or Catch of the day',
        },
        {
          name: 'Chocolate fondant with vanilla ice cream, or 2 scoops of homemade ice cream',
        },
      ],
      name: 'Children’s Menu',
      note: 'For children under 10 years old only.',
      price: 17,
      priceLabel: '€17.00',
    },
  ],
  setMenusEyebrow: 'Gastronomic set menus',
  setMenusHeading: 'Set menus from €25 to €63',
  takeawayLinkCta: 'View takeaway menu',
};

const FR_TAKEAWAY_MENU: TakeawayMenuCatalog = {
  bookingCta: 'Réserver ou demander un devis',
  dietaryNote:
    'Tous nos prix sont nets et service compris (hors boissons). Signalez toute allergie ou intolérance lors de la commande afin que le chef adapte la recette.',
  festiveEyebrow: 'Édition saisonnière des fêtes de fin d’année',
  festiveHeading: 'Plats de fêtes à emporter (Noël & Saint-Sylvestre)',
  festiveNote:
    'Retrait au restaurant (25 rue de Lattre de Tassigny, 85710 La Garnache) le jeudi 24 décembre et le jeudi 31 décembre de 10h30 à 12h00, sur commande préalable au 02 51 49 05 99 ou à reservationssaintthomas@gmail.com.',
  festiveSections: [
    {
      items: [
        {
          description:
            'Gravlax de thon rouge au nori grillé et tobiko · Bonbon de saumon fumé, crème citronnée et caviar de hareng · Croque-monsieur truffe de Dordogne et bœuf Wagyu (pas de vente à l’unité)',
          name: 'Trio d’amuses-bouches festifs (les 3 pièces)',
          price: 9,
          priceLabel: '9,00 € les 3',
        },
      ],
      name: 'Amuses-bouches de fêtes',
    },
    {
      items: [
        {
          description:
            'Salmi de pigeonneau roulé au foie gras, chutney aux pistaches de Sicile (servi froid)',
          name: 'Pâté en croûte festif',
          price: 23,
          priceLabel: '23,00 €',
        },
        {
          description:
            'Crémeux, billes de racines, beurre de kalamanzi, samoussa de bardes curry coco (à réchauffer)',
          name: 'Saint-Jacques snackées',
          price: 23,
          priceLabel: '23,00 €',
        },
      ],
      name: 'Entrées de fêtes',
    },
    {
      items: [
        {
          description:
            'Homard, sole, Saint-Jacques, raviole de crustacés, minestrone de légumes, sauce Nantua',
          name: 'Cocotte de homard, sole & Saint-Jacques',
          price: 32,
          priceLabel: '32,00 €',
        },
        {
          description:
            'Monochrome de légumes aux céréales, crème de cèpes au vin jaune, jus corsé',
          name: 'Pintade chaponnée aux cèpes',
          price: 28,
          priceLabel: '28,00 €',
        },
      ],
      name: 'Plats de fêtes',
    },
    {
      items: [
        {
          description:
            'Gianduja pailleté, confit au yuzu, mousse mandarine de Corse',
          name: 'Biscuit noisettes du Piémont',
          price: 8,
          priceLabel: '8,00 €',
        },
        {
          description: 'Duja praliné sésame grillé, marmelade exotique passion',
          name: 'Chocolat Guanaja',
          price: 8,
          priceLabel: '8,00 €',
        },
      ],
      name: 'Desserts de fêtes',
    },
  ],
  howToOrderEyebrow: 'Mode d’emploi',
  howToOrderHeading: 'Comment commander vos plats gastronomiques à emporter',
  howToOrderSteps: [
    {
      body: 'Appelez-nous au 02 51 49 05 99 ou écrivez à reservationssaintthomas@gmail.com pour composer votre menu à emporter selon vos envies et le nombre de convives.',
      title: '1. Réservez à l’avance',
    },
    {
      body: 'Venez retirer vos plats au restaurant, 25 rue de Lattre de Tassigny à La Garnache (à 6 min de Challans), présentés en cocottes individuelles déjà dressées.',
      title: '2. Retrait au restaurant',
    },
    {
      body: 'Chaque cocotte est prête à être réchauffée simplement au four selon nos consignes précises, pour retrouver à la maison la justesse de cuisson du Petit Saint Thomas.',
      title: '3. Réchauffage minute au four',
    },
  ],
  introBody:
    'Retrouvez la cuisine gastronomique 100 % fait-maison de David Bourmaud directement à votre table, en Vendée. Nos plats à emporter sont dressés en cocottes individuelles prêtes à réchauffer au four, idéales pour un dîner raffiné à la maison, un repas de famille près de Challans ou un séjour au Clos du Petit Saint Thomas.',
  introEyebrow: 'Cocottes gastronomiques fait-maison · La Garnache',
  introHeading: 'La carte complète des plats à emporter',
  leClosNote:
    'Vous séjournez au Clos du Petit Saint Thomas (16 Grand Rue, La Garnache) ? Nos petits-déjeuners maison, apéritifs, cocottes familiales et plateaux plancha bio peuvent être livrés directement dans votre gîte sur commande la veille avant midi.',
  menuLinkCta: 'Découvrir la carte du restaurant',
  regularEyebrow: 'Toute l’année sur commande',
  regularHeading: 'Plats à emporter de saison',
  regularSections: [
    {
      items: [
        {
          name: 'Entrée du Menu Petit Saint Thomas',
          price: 15,
          priceLabel: '15,00 €',
        },
        {
          description:
            'Textures de panais, hollandaise kalamanzi, feuilletée au pavot, éclats de châtaignes',
          name: 'Saint-Jacques snackées',
          price: 19,
          priceLabel: '19,00 €',
        },
        {
          description:
            'Pâté en croûte autour de la volaille et du foie gras, poireaux pickles, oignons grelot, citron noir',
          name: 'Oreiller Belle Aurore',
          price: 18,
          priceLabel: '18,00 €',
        },
        {
          description:
            'Croustillant de bardes, crémeux curry coco, vinaigrette passion',
          name: 'Saint-Jacques',
          price: 23,
          priceLabel: '23,00 €',
        },
      ],
      name: 'Entrées à emporter',
    },
    {
      items: [
        {
          name: 'Poisson ou viande du Menu Petit Saint Thomas',
          price: 19,
          priceLabel: '19,00 €',
        },
        {
          description:
            'Cuissot, épaule et poitrine, monochrome de légumes aux airelles, jus aux baies de genièvre',
          name: 'Sanglier retour de chasse de Sologne',
          price: 22,
          priceLabel: '22,00 €',
        },
        {
          description:
            'Beurre de corail aux herbes, chou farci, crème de courge au jus de bardes de Saint-Jacques',
          name: 'Merlu de nos côtes',
          price: 22,
          priceLabel: '22,00 €',
        },
        {
          description:
            'Pressé de pommes de terre aux herbes sèches, légumes rôtis, beurre de champignons',
          name: 'Pièce de bœuf française roulée au jambon',
          price: 25,
          priceLabel: '25,00 €',
        },
        {
          description:
            'Petits légumes de saison, velouté de courge au jus de bardes de Saint-Jacques',
          name: 'Cassolette de Saint-Jacques',
          price: 26,
          priceLabel: '26,00 €',
        },
      ],
      name: 'Plats à emporter',
    },
    {
      items: [
        {
          name: 'Dessert du Menu Petit Saint Thomas',
          price: 8,
          priceLabel: '8,00 €',
        },
        {
          name: 'Déclinaison de desserts',
          price: 8,
          priceLabel: '8,00 €',
        },
        {
          name: 'Parfait au chocolat Jivara',
          price: 8,
          priceLabel: '8,00 €',
        },
        {
          description:
            'Praliné cacahuète sarrasin, ganache montée chocolat noir cardamome, crème glacée café',
          name: 'Biscuit chocolat Valrhona',
          price: 8,
          priceLabel: '8,00 €',
        },
        {
          description:
            'Ananas confit, marmelade rhum vanille, sorbet exotique, gel galanga, siphon vanillé',
          name: 'Finger coco ananas confit',
          price: 8,
          priceLabel: '8,00 €',
        },
      ],
      name: 'Desserts à emporter',
    },
  ],
};

const EN_TAKEAWAY_MENU: TakeawayMenuCatalog = {
  bookingCta: 'Book or request a quote',
  dietaryNote:
    'All prices are net and include service (beverages excluded). Please mention any allergy or intolerance when placing your order so the chef can adapt your dish.',
  festiveEyebrow: 'Seasonal holiday edition',
  festiveHeading: 'Festive takeaway dishes (Christmas & New Year’s Eve)',
  festiveNote:
    'Collection at the restaurant (25 rue de Lattre de Tassigny, 85710 La Garnache) on Thursday 24 December and Thursday 31 December from 10:30 to 12:00, by advance order at +33 2 51 49 05 99 or reservationssaintthomas@gmail.com.',
  festiveSections: [
    {
      items: [
        {
          description:
            'Bluefin tuna gravlax with toasted nori & tobiko · Smoked salmon bonbon with lemon cream & herring roe · Dordogne truffle & Wagyu croque-monsieur (sold as a set of 3)',
          name: 'Festive amuse-bouche trio (3 pieces)',
          price: 9,
          priceLabel: '€9.00 / 3 pcs',
        },
      ],
      name: 'Festive appetisers',
    },
    {
      items: [
        {
          description:
            'Squab pigeon salmi rolled with foie gras, Sicilian pistachio chutney (served chilled)',
          name: 'Festive pâté en croûte',
          price: 23,
          priceLabel: '€23.00',
        },
        {
          description:
            'Root-vegetable pearls, calamansi butter, coconut-curry scallop samosa (served warm)',
          name: 'Seared scallops',
          price: 23,
          priceLabel: '€23.00',
        },
      ],
      name: 'Festive starters',
    },
    {
      items: [
        {
          description:
            'Lobster, Dover sole, scallops, shellfish raviolo, vegetable minestrone, Nantua sauce',
          name: 'Lobster, sole & scallop cocotte',
          price: 32,
          priceLabel: '€32.00',
        },
        {
          description:
            'Grain-and-vegetable medley, porcini & Vin Jaune cream, rich poultry jus',
          name: 'Caponised guinea fowl with porcini',
          price: 28,
          priceLabel: '€28.00',
        },
      ],
      name: 'Festive main courses',
    },
    {
      items: [
        {
          description: 'Crisp gianduja, yuzu confit, Corsican mandarin mousse',
          name: 'Piedmont hazelnut biscuit',
          price: 8,
          priceLabel: '€8.00',
        },
        {
          description:
            'Toasted-sesame praline duja, exotic passion-fruit marmalade',
          name: 'Guanaja dark chocolate',
          price: 8,
          priceLabel: '€8.00',
        },
      ],
      name: 'Festive desserts',
    },
  ],
  howToOrderEyebrow: 'How it works',
  howToOrderHeading: 'How to order homemade fine-dining takeaway in Vendée',
  howToOrderSteps: [
    {
      body: 'Call +33 2 51 49 05 99 or email reservationssaintthomas@gmail.com to select your starters, mains and desserts in advance.',
      title: '1. Order ahead',
    },
    {
      body: 'Collect your order at 25 rue de Lattre de Tassigny in La Garnache (6 minutes from Challans), neatly plated in individual cocottes.',
      title: '2. Collect at the restaurant',
    },
    {
      body: 'Warm each cocotte gently in the oven using our simple heating notes to enjoy Le Petit Saint Thomas quality at home.',
      title: '3. Easy oven reheating',
    },
  ],
  introBody:
    'Enjoy Chef David Bourmaud’s 100% homemade MICHELIN Guide-selected cooking at home in Vendée. Our takeaway dishes are plated in individual oven-ready cocottes, ideal for a relaxed gourmet dinner near Challans, a family celebration, or a stay at our sister gîte Le Clos du Petit Saint Thomas.',
  introEyebrow: 'Homemade gourmet cocottes · La Garnache',
  introHeading: 'Complete takeaway menu & prices',
  leClosNote:
    'Staying at Le Clos du Petit Saint Thomas (16 Grand Rue, La Garnache)? Homemade breakfast baskets, aperitifs, family-sized cocottes and organic plancha platters can also be delivered directly to your gîte when ordered by noon the day before.',
  menuLinkCta: 'Explore the restaurant menu',
  regularEyebrow: 'Year-round on advance order',
  regularHeading: 'Seasonal takeaway dishes',
  regularSections: [
    {
      items: [
        {
          name: 'Starter from the Menu Petit Saint Thomas',
          price: 15,
          priceLabel: '€15.00',
        },
        {
          description:
            'Parsnip textures, calamansi hollandaise, poppy-seed puff pastry, roasted chestnuts',
          name: 'Seared scallops',
          price: 19,
          priceLabel: '€19.00',
        },
        {
          description:
            'Poultry and foie gras pâté en croûte, pickled leeks, pearl onions, black lemon',
          name: 'Oreiller Belle Aurore',
          price: 18,
          priceLabel: '€18.00',
        },
        {
          description:
            'Crispy scallop trimmings, coconut-curry cream, passion-fruit vinaigrette',
          name: 'Scallops Terre & Mer',
          price: 23,
          priceLabel: '€23.00',
        },
      ],
      name: 'Takeaway starters',
    },
    {
      items: [
        {
          name: 'Fish or meat dish from the Menu Petit Saint Thomas',
          price: 19,
          priceLabel: '€19.00',
        },
        {
          description:
            'Haunch, shoulder and belly, cranberry-glazed vegetables, juniper-berry jus',
          name: 'Wild boar from Sologne',
          price: 22,
          priceLabel: '€22.00',
        },
        {
          description:
            'Herb coral butter, stuffed cabbage, squash cream with scallop-trimming jus',
          name: 'Atlantic hake',
          price: 22,
          priceLabel: '€22.00',
        },
        {
          description:
            'Herb-pressed potatoes, roasted seasonal vegetables, mushroom butter',
          name: 'French beef cut rolled in ham',
          price: 25,
          priceLabel: '€25.00',
        },
        {
          description:
            'Seasonal baby vegetables, squash velouté with scallop-trimming jus',
          name: 'Scallop cassolette',
          price: 26,
          priceLabel: '€26.00',
        },
      ],
      name: 'Takeaway main courses',
    },
    {
      items: [
        {
          name: 'Dessert from the Menu Petit Saint Thomas',
          price: 8,
          priceLabel: '€8.00',
        },
        {
          name: 'Tasting selection of desserts',
          price: 8,
          priceLabel: '€8.00',
        },
        {
          name: 'Jivara milk-chocolate parfait',
          price: 8,
          priceLabel: '€8.00',
        },
        {
          description:
            'Peanut-buckwheat praline, cardamom dark-chocolate whipped ganache, coffee ice cream',
          name: 'Valrhona chocolate biscuit',
          price: 8,
          priceLabel: '€8.00',
        },
        {
          description:
            'Candied pineapple, rum-vanilla marmalade, exotic sorbet, galangal gel, vanilla foam',
          name: 'Coconut & candied pineapple finger',
          price: 8,
          priceLabel: '€8.00',
        },
      ],
      name: 'Takeaway desserts',
    },
  ],
};

export const getRestaurantMenuData = (locale: string): RestaurantMenuCatalog =>
  locale === 'en' ? EN_RESTAURANT_MENU : FR_RESTAURANT_MENU;

export const getTakeawayMenuData = (locale: string): TakeawayMenuCatalog =>
  locale === 'en' ? EN_TAKEAWAY_MENU : FR_TAKEAWAY_MENU;
