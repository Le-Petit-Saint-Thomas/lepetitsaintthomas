import type { Activity, FooterLink, GalleryImage, Housing, Service } from "@/types/content";
import type {
  ActivityDetail,
  GalleryGroup,
  HousingDetail,
  SiteContent,
} from "./types";

// Le Clos du Petit Saint Thomas — real French content (canonical).
// Verbatim copy sourced from docs/superpowers/specs/2026-06-02-content-inventory.md.
// Filler written to fill rich template sections is marked TODO(content).

export const housings: Housing[] = [
  {
    slug: "la-villa-arty",
    name: "La Villa Arty",
    description:
      "Une maison sur deux niveaux classée 4 étoiles, jusqu'à 12 personnes, à la décoration « Arty » qui met à l'honneur les artistes locaux — avec son sauna et son entrée privative.",
    href: "/hebergements/la-villa-arty",
    thumbImage: "/photos/housing/entree-arty.jpg",
    mainImage: "/photos/housing/entree-arty.jpg",
  },
  {
    slug: "l-atelier-d-artistes",
    name: "L'Atelier d'Artistes",
    description:
      "Un ancien atelier de peintre rénové, classé 4 étoiles, jusqu'à 6 personnes, avec sa grande verrière ouverte sur le patio et son entrée privative.",
    href: "/hebergements/l-atelier-d-artistes",
    thumbImage: "/photos/housing/entree-artiste.jpg",
    mainImage: "/photos/housing/entree-artiste.jpg",
  },
  {
    slug: "le-clos-du-petit-saint-thomas",
    name: "Le Clos du Petit Saint Thomas",
    description:
      "La Villa Arty et l'Atelier d'Artistes réunis : jusqu'à 18 couchages et un extérieur entièrement privatisé, autour du patio du XVIIᵉ siècle.",
    href: "/hebergements/le-clos-du-petit-saint-thomas",
    thumbImage: "/photos/housing/patio.jpg",
    mainImage: "/photos/housing/patio.jpg",
  },
];

export const housingDetails: Record<string, HousingDetail> = {
  "la-villa-arty": {
    ...housings[0],
    tagline: "Une maison d'artistes, jusqu'à 12 personnes",
    intro:
      "La Villa Arty est une maison sur 2 niveaux à louer tout au long de l'année, classée 4 étoiles. Elle peut accueillir jusqu'à 12 personnes et possède son entrée privative. La décoration se veut « Arty », marquée par des touches artistiques fortes et la mise à l'honneur de nos artistes locaux. Profitez des chambres Paul Baudry, Henry Simon, Florelle…",
    storyHeading: "L'esprit Arty",
    storyBody:
      "Touches artistiques fortes, œuvres d'artistes locaux et chambres qui portent leurs noms — Paul Baudry, Henry Simon, Florelle… : la Villa Arty cultive l'art de recevoir dans une atmosphère chaleureuse et inspirée.",
    designToneSubtitle:
      "Une décoration « Arty », ponctuée de touches artistiques et d'œuvres d'artistes locaux.",
    rooms: [
      {
        count: "4",
        name: "chambres doubles",
        description:
          "Spacieuses et lumineuses, chacune avec sa propre salle de bain — dont les chambres Paul Baudry, Henry Simon et Florelle, desservies à l'étage par un vieil escalier en bois donnant sur le patio.",
      },
      {
        count: "1",
        name: "salon & salle à manger",
        description:
          "Au rez-de-chaussée, un salon douillet avec deux canapés doubles convertibles et une salle à manger conviviale.",
      },
      {
        count: "1",
        name: "cuisine entièrement équipée",
        description: "Tout le nécessaire pour cuisiner et se réunir.",
      },
      {
        count: "1",
        name: "sauna quatre places",
        description:
          "Installé dans l'ancienne pièce du four à bois, avec sa salle de douche et WC.",
      },
    ],
    roomFeaturesTitle: "À votre disposition :",
    roomFeatures: [
      "Lits faits à l'arrivée",
      "Linge de maison & de toilette (draps, serviettes, torchons)",
      "Shampooing & gel douche éco-responsables",
      "Cuisine entièrement équipée & électroménager",
      "Vélos à disposition",
      "WiFi",
      "Sauna quatre places",
      "Parking gratuit & terrasse",
    ],
    amenitiesSubtitle: "Jusqu'à 12 personnes — 4 chambres, 5 salles de bain",
    amenities: [
      { title: "Capacité", description: "jusqu'à 12 personnes (12 couchages)" },
      { title: "Chambres", description: "4 chambres doubles + 2 canapés doubles convertibles" },
      { title: "Salles de bain", description: "5 salles de bain" },
      { title: "Sauna", description: "sauna quatre places" },
      { title: "Extérieur", description: "terrasse, accès au patio & parking gratuit" },
      { title: "Équipements", description: "WiFi, électroménager, entrée privative" },
    ],
    locationHeading: "Situation",
    locationBody:
      "Au cœur du bourg historique de La Garnache, sur la bande rétro-littorale vendéenne. Toutes les commodités sont accessibles à pied ; les premières plages sont à 20 minutes et le Puy du Fou à une heure.",
    galleryHeading: "La Villa Arty en images",
    galleryBlurb:
      "Découvrez les espaces de la Villa Arty — salon, chambres d'artistes, sauna et patio intérieur.",
    galleryImages: [
      { src: "/photos/housing/entree-arty.jpg", alt: "Entrée de la Villa Arty" },
      { src: "/photos/housing/arty-gallery1.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery2.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery3.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery4.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery5.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery6.jpg", alt: "La Villa Arty" },
    ],
  },
  "l-atelier-d-artistes": {
    ...housings[1],
    tagline: "Un atelier de peintre, jusqu'à 6 personnes",
    intro:
      "L'Atelier d'Artistes est un ancien atelier de peintre aujourd'hui rénové, à louer tout au long de l'année, classé 4 étoiles. Il peut accueillir jusqu'à 6 personnes et bénéficie d'une entrée privative.",
    storyHeading: "L'esprit atelier",
    storyBody:
      "Ancien atelier de peintre rénové, l'Atelier d'Artistes conserve son âme créative — notamment sa grande verrière ouverte sur le patio, idéale pour cuisiner, se réunir et laisser entrer la lumière.",
    designToneSubtitle:
      "Le caractère d'un atelier d'artiste, baigné de lumière par sa grande verrière.",
    rooms: [
      {
        count: "1",
        name: "suite spacieuse",
        description: "À l'étage, une suite spacieuse et lumineuse.",
      },
      {
        count: "1",
        name: "chambre double",
        description: "À l'étage également, une chambre double ouverte sur le patio.",
      },
      {
        count: "1",
        name: "salon & verrière",
        description:
          "Au rez-de-chaussée, un salon douillet avec un canapé double convertible et une grande verrière donnant sur le patio, pour cuisiner et se réunir.",
      },
      {
        count: "1",
        name: "salle de douche & buanderie",
        description: "Une salle de douche avec WC et une buanderie complètent l'équipement.",
      },
    ],
    roomFeaturesTitle: "À votre disposition :",
    roomFeatures: [
      "Lits faits à l'arrivée",
      "Linge de maison & de toilette (draps, serviettes, torchons)",
      "Shampooing & gel douche éco-responsables",
      "Cuisine entièrement équipée & électroménager",
      "Vélos à disposition",
      "WiFi",
      "Parking gratuit & terrasse",
    ],
    amenitiesSubtitle: "Jusqu'à 6 personnes — 2 chambres, 2 salles de bain",
    amenities: [
      { title: "Capacité", description: "jusqu'à 6 personnes (6 couchages)" },
      { title: "Chambres", description: "1 suite + 1 chambre double + 1 canapé double convertible" },
      { title: "Salles de bain", description: "2 salles de bain" },
      { title: "Verrière", description: "grande verrière donnant sur le patio" },
      { title: "Extérieur", description: "terrasse, accès au patio & parking gratuit" },
      { title: "Équipements", description: "WiFi, électroménager, buanderie, entrée privative" },
    ],
    locationHeading: "Situation",
    locationBody:
      "Au cœur du bourg historique de La Garnache, sur la bande rétro-littorale vendéenne. Toutes les commodités sont accessibles à pied ; les premières plages sont à 20 minutes et le Puy du Fou à une heure.",
    galleryHeading: "L'Atelier d'Artistes en images",
    galleryBlurb:
      "Découvrez les espaces de l'Atelier d'Artistes — salon, verrière, chambres et patio.",
    galleryImages: [
      { src: "/photos/housing/entree-artiste.jpg", alt: "Entrée de l'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery1.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery2.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery3.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery4.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery5.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery6.jpg", alt: "L'Atelier d'Artistes" },
    ],
  },
  "le-clos-du-petit-saint-thomas": {
    ...housings[2],
    tagline: "Les deux gîtes réunis, jusqu'à 18 couchages",
    // TODO(content): combined "Le Clos" copy is composed from the two gîtes' real facts
    // (no dedicated source copy existed beyond reciprocal sentences) — review with owner.
    intro:
      "Le Clos du Petit Saint Thomas réunit la Villa Arty (12 couchages) et l'Atelier d'Artistes (6 couchages), reliés par le patio. Privatisez l'ensemble pour accueillir jusqu'à 18 personnes, avec un extérieur entièrement privatif.",
    storyHeading: "Deux bâtisses du XVIIᵉ siècle",
    storyBody:
      "Plus de 400 m² entièrement refaits par deux architectes locaux, où le charme d'antan rencontre le confort moderne et une décoration artistique. Les deux bâtisses et leur patio du XVIIᵉ siècle, sans vis-à-vis, forment un véritable hôtel privé au cœur de La Garnache.",
    designToneSubtitle:
      "Charme d'antan et confort moderne, à la décoration artistique, autour d'un patio sans vis-à-vis.",
    rooms: [
      {
        count: "6",
        name: "chambres",
        description:
          "4 chambres dans la Villa Arty et 2 dans l'Atelier d'Artistes, toutes avec leur salle de bain.",
      },
      {
        count: "1",
        name: "patio de 80 m²",
        description:
          "Une cour intérieure pavée et arborée, sans vis-à-vis, reliant les deux bâtisses — plancha, brasero et grande table de jardin.",
      },
      {
        count: "1",
        name: "sauna quatre places",
        description: "Dans la Villa Arty, installé dans l'ancienne pièce du four à bois.",
      },
      {
        count: "2",
        name: "salons & cuisines équipées",
        description:
          "Chaque maison dispose de son salon, de sa cuisine entièrement équipée et de son entrée privative.",
      },
    ],
    roomFeaturesTitle: "À votre disposition :",
    roomFeatures: [
      "Lits faits à l'arrivée",
      "Linge de maison & de toilette (draps, serviettes, torchons)",
      "Shampooing & gel douche éco-responsables",
      "Deux cuisines entièrement équipées & électroménager",
      "Vélos à disposition",
      "WiFi",
      "Sauna quatre places",
      "Patio de 80 m² : plancha, brasero & grande table de jardin",
    ],
    amenitiesSubtitle: "Jusqu'à 18 couchages — extérieur entièrement privatif",
    amenities: [
      { title: "Capacité", description: "jusqu'à 18 couchages (12 + 6)" },
      { title: "Chambres", description: "6 chambres au total" },
      { title: "Salles de bain", description: "7 salles de bain (5 + 2)" },
      { title: "Patio", description: "cour intérieure de 80 m², sans vis-à-vis" },
      { title: "Sauna", description: "sauna quatre places dans la Villa Arty" },
      { title: "Extérieur", description: "entièrement privatif, parking gratuit" },
    ],
    locationHeading: "Situation",
    locationBody:
      "En plein bourg de La Garnache, dans une rue tranquille et sans vis-à-vis, entre Nantes, Challans et Noirmoutier. Toutes les commodités sont à pied ; plages, Puy du Fou et Marais Breton Vendéen sont à proximité.",
    galleryHeading: "Le Clos en images",
    galleryBlurb:
      "Le patio, les deux bâtisses et leurs espaces de vie — un aperçu du Clos du Petit Saint Thomas.",
    galleryImages: [
      { src: "/photos/housing/patio.jpg", alt: "Le patio du Clos" },
      { src: "/photos/housing/patio-gallery1.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery2.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery3.jpg", alt: "Le patio" },
      { src: "/photos/housing/entree-arty.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/entree-artiste.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/patio-gallery4.jpg", alt: "Le patio" },
    ],
  },
};

// Home "Services" section — 4 cards summarising what's included / on offer.
export const services: Service[] = [
  {
    number: "01",
    title: "Services inclus",
    description:
      "Lits faits, linge de maison et de toilette, produits de bain éco-responsables, vaisselle et torchons : tout est prêt dès votre arrivée.",
    image: "/photos/service/shower.jpg",
  },
  {
    number: "02",
    title: "Cuisine & électroménager",
    description:
      "Une cuisine entièrement équipée, l'électroménager au complet, et même quelques vélos à votre disposition.",
    image: "/photos/service/kitchen.jpg",
  },
  {
    number: "03",
    title: "Ménage",
    description:
      "Sur les séjours de 10 jours ou plus, un ménage est inclus pour rafraîchir le linge de lit et les serviettes.",
    image: "/photos/service/sink.jpg",
  },
  {
    number: "04",
    title: "Services sur mesure",
    description:
      "Paniers petit-déjeuner maison, repas à emporter, dégustation de vins, coaching sportif, massage à domicile, VTC… à réserver avant ou pendant votre séjour.",
    image: "/photos/service/breakfast.jpg",
  },
];

// Paid add-ons shown on the dedicated /services page (with real prices).
export const extraServices: Service[] = [
  {
    number: "05",
    title: "Panier petit-déjeuner 100 % maison",
    description:
      "Préparé par Le Petit Saint Thomas. 12 €/pers en version sucrée, 19 €/pers en version sucrée + salée. Commande avant 10h la veille.",
    image: "/photos/service/breakfast.jpg",
  },
  {
    number: "06",
    title: "Apéritifs, repas à emporter & grillades",
    description:
      "Faits maison par le restaurant Le Petit Saint Thomas. Commande avant 12h la veille, livrés sur place.",
    image: "/photos/service/table.jpg",
  },
  {
    number: "07",
    title: "Livraison d'un panier de courses",
    description: "Avant votre arrivée, sur commande préalable.",
    image: "/photos/service/grocery.jpg",
  },
  {
    number: "08",
    title: "Dégustation de vins",
    description:
      "Créée sur mesure et animée par une professionnelle. De 2 à 18 personnes, à partir de 30 €/pers.",
    image: "/photos/service/wine.jpg",
  },
  {
    number: "09",
    title: "Massage à domicile",
    description:
      "Soin d'une heure, corps entier, à l'huile bio, réalisé par une professionnelle. 65 €/h.",
    image: "/photos/service/massage.jpg",
  },
  {
    number: "10",
    title: "Coaching sportif",
    description:
      "Renforcement musculaire, cross training ou pilates, en solo ou en groupe. 55 €/h pour un groupe d'au moins 2 personnes.",
    image: "/photos/service/sea.jpg", // TODO(content): no dedicated sport photo — placeholder
  },
];

export const allServices: Service[] = [...services, ...extraServices];

// Home "On-site experiences" section.
export const onsiteExperiences: Service[] = [
  {
    number: "01",
    title: "Le sauna",
    description:
      "Un sauna quatre places dans la Villa Arty, installé dans l'ancien fournil — pour se détendre après une journée au grand air.",
    image: "/photos/home/sauna.jpg",
  },
  {
    number: "02",
    title: "Le patio du XVIIᵉ",
    description:
      "Une cour intérieure de 80 m², pavée et arborée, sans vis-à-vis : plancha, brasero et grande table de jardin, entourés d'agapanthes et d'hortensias.",
    image: "/photos/housing/patio.jpg",
  },
  {
    number: "03",
    title: "Une décoration d'artistes",
    description:
      "Des intérieurs « Arty » qui mettent à l'honneur les artistes locaux, jusque dans le nom des chambres.",
    image: "/photos/housing/arty-gallery1.jpg",
  },
  {
    number: "04",
    title: "La privatisation",
    description:
      "Réunions de famille, mariages en petit comité, séminaires, shootings photo… privatisez le Clos pour vos événements, avec ou sans couchage.",
    image: "/photos/privatisation/meeting.jpg",
  },
];

// "Activities" repurposed → Alentours (the area).
export const activities: Activity[] = [
  { slug: "plages", title: "Les plages", image: "/photos/service/sea.jpg" },
  { slug: "puy-du-fou", title: "Le Puy du Fou", image: "/photos/service/puy-fou.png" },
  { slug: "passage-du-gois", title: "Le passage du Gois", image: "/photos/service/gois.png" },
  { slug: "noirmoutier", title: "L'île de Noirmoutier", image: "/photos/service/gois.png" },
  { slug: "marais-breton", title: "Le Marais Breton Vendéen", image: "/photos/service/sea.jpg" },
  { slug: "a-velo", title: "À vélo", image: "/photos/gallery/optimized/galerie6.webp" },
  { slug: "commerces", title: "Tout à pied", image: "/photos/gallery/optimized/galerie3.webp" },
];

export const activityDetails: ActivityDetail[] = [
  {
    ...activities[0],
    tagline: "À 20 minutes des premières plages.",
    description:
      "Saint-Jean-de-Monts à 20 min, le port de Saint-Gilles-Croix-de-Vie à 25 min, l'île de Noirmoutier et son passage du Gois à 30 min, la baie des Sables-d'Olonne à 1 h.",
  },
  {
    ...activities[1],
    tagline: "Le grand parc à une heure.",
    description:
      "Le Puy du Fou, plusieurs fois élu meilleur parc du monde, est à 1 h de route du Clos — une journée à ne pas manquer.",
  },
  {
    ...activities[2],
    tagline: "La route qui disparaît sous la mer.",
    description:
      "Le célèbre passage du Gois, qui relie le continent à l'île de Noirmoutier, est à 30 minutes — à découvrir à marée basse.",
  },
  {
    ...activities[3],
    tagline: "L'île aux mimosas.",
    description:
      "L'île de Noirmoutier, ses marais salants et ses plages, est à 30 minutes par le pont ou le passage du Gois.",
  },
  {
    ...activities[4],
    tagline: "Entre marais et bocage.",
    description:
      "La Garnache est bordée d'un côté par le Marais Breton Vendéen, de l'autre par le bocage et ses prairies et forêts — idéal pour les balades nature.",
  },
  {
    ...activities[5],
    tagline: "Explorez à vélo.",
    description:
      "Des vélos sont à votre disposition pour parcourir le bourg et les chemins des environs.",
  },
  {
    ...activities[6],
    tagline: "Tout est accessible à pied.",
    description:
      "Supermarché, boulangerie, pharmacie, restaurant, banque, fleuriste, tabac et bureau de poste sont à pied. Challans est à 5 min en voiture, Nantes à 45 min.",
  },
];

export const extraActivityDetails: ActivityDetail[] = [];

export const allActivityDetails: ActivityDetail[] = [
  ...activityDetails,
  ...extraActivityDetails,
];

// Home gallery marquee — 5 images.
export const galleryImages: GalleryImage[] = [
  { src: "/photos/gallery/optimized/galerie1.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie2.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie3.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie4.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie5.webp", alt: "Le Clos du Petit Saint Thomas" },
];

// Extended gallery for the /gallery page.
export const fullGallery: GalleryImage[] = [
  ...galleryImages,
  { src: "/photos/gallery/optimized/galerie6.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie7.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie8.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie9.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie10.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie11.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie12.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie13.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/galerie14.webp", alt: "Le Clos du Petit Saint Thomas" },
  { src: "/photos/gallery/optimized/salon-clos.webp", alt: "Le salon du Clos" },
];

// /gallery page — three housing-grouped photo grids.
export const galleryByHousing: GalleryGroup[] = [
  {
    slug: "la-villa-arty",
    anchor: "la-villa-arty",
    label: "La Villa Arty",
    images: [
      { src: "/photos/housing/entree-arty.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery1.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery2.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery3.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery4.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery5.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/arty-gallery6.jpg", alt: "La Villa Arty" },
    ],
  },
  {
    slug: "l-atelier-d-artistes",
    anchor: "l-atelier-d-artistes",
    label: "L'Atelier d'Artistes",
    images: [
      { src: "/photos/housing/entree-artiste.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery1.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery2.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery3.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery4.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery5.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/artiste-gallery6.jpg", alt: "L'Atelier d'Artistes" },
    ],
  },
  {
    slug: "le-clos-du-petit-saint-thomas",
    anchor: "le-patio",
    label: "Le Patio & Le Clos",
    images: [
      { src: "/photos/housing/patio.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery1.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery2.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery3.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery4.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery5.jpg", alt: "Le patio" },
      { src: "/photos/housing/patio-gallery6.jpg", alt: "Le patio" },
    ],
  },
];

export const faqs = [
  {
    q: "Quelle est la capacité des hébergements ?",
    a: "La Villa Arty accueille jusqu'à 12 personnes, l'Atelier d'Artistes jusqu'à 6, et le Clos complet (les deux réunis) jusqu'à 18 couchages.",
  },
  {
    q: "À quelle heure se font l'arrivée et le départ ?",
    a: "L'arrivée se fait à partir de 15h et le départ avant 10h. Pensez à nous prévenir en cas d'arrivée tardive.",
  },
  {
    q: "Le linge et les produits de bain sont-ils fournis ?",
    a: "Oui : lits faits à l'arrivée, linge de maison et de toilette (draps, serviettes, torchons) et produits de bain éco-responsables (gel douche, savon, shampooing) sont inclus.",
  },
  {
    q: "Y a-t-il un sauna ?",
    a: "Oui, un sauna quatre places se trouve dans la Villa Arty, installé dans l'ancienne pièce du four à bois.",
  },
  {
    q: "Le ménage est-il compris ?",
    a: "Les frais de ménage sont à régler en supplément à la réservation. Pour les séjours de plus de 10 jours, un ménage supplémentaire est inclus.",
  },
  {
    q: "Quel est le montant de la caution ?",
    a: "Une caution de 2000 € est demandée par bâtisse (Villa Arty ou Atelier d'Artistes), soit 4000 € pour le Clos complet.",
  },
  {
    q: "Peut-on privatiser le lieu pour un événement ?",
    a: "Oui. Le Clos, la Villa Arty et l'Atelier d'Artistes se privatisent pour vos événements privés ou professionnels, avec ou sans couchage — à la demi-journée, à la journée ou pour une ou plusieurs nuitées.",
  },
  {
    q: "Le WiFi est-il disponible ?",
    a: "Oui, le WiFi est disponible dans les deux hébergements.",
  },
  {
    q: "Y a-t-il un parking ?",
    a: "Un parking gratuit et une terrasse sont à votre disposition.",
  },
  {
    q: "Proposez-vous des services sur mesure ?",
    a: "Oui : paniers petit-déjeuner maison, repas à emporter, dégustation de vins, coaching sportif, massage à domicile, chauffeur VTC… à réserver avant ou pendant votre séjour.",
  },
];

export const contact = {
  address: "Centre bourg, 85710 La Garnache",
  email: "contact@leclosdupetitsaintthomas.com",
  emailHref: "mailto:contact@leclosdupetitsaintthomas.com",
  phone: "02 51 49 05 99",
  phoneHref: "tel:+33251490599",
};

export const sitemapLinks: FooterLink[] = [
  { label: "Accueil", href: "/" },
  { label: "À propos", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Alentours", href: "/alentours" },
  { label: "Galerie", href: "/gallery" },
  { label: "Privatisation", href: "/privatisation" },
  { label: "Contact", href: "/contact" },
];

export const socialLinks: FooterLink[] = [
  { label: "Facebook", href: "https://www.facebook.com/leclosdupetitsaintthomas", external: true },
  { label: "Instagram", href: "https://www.instagram.com/leclosdupetitsaintthomas/", external: true },
];

export const fr: SiteContent = {
  housings,
  housingDetails,
  services,
  extraServices,
  allServices,
  onsiteExperiences,
  activities,
  activityDetails,
  extraActivityDetails,
  allActivityDetails,
  galleryImages,
  fullGallery,
  galleryByHousing,
  faqs,
  contact,
  sitemapLinks,
  socialLinks,
};
