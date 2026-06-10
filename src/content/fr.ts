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
      "Une maison sur deux niveaux classée 4 étoiles, jusqu'à 12 personnes, à la décoration « Arty » qui met à l'honneur les artistes locaux, avec son sauna et son entrée privative.",
    href: "/hebergements/la-villa-arty",
    thumbImage: "/photos/housing/arty-thumb.jpg",
    mainImage: "/photos/housing/arty-main.jpg",
  },
  {
    slug: "l-atelier-d-artistes",
    name: "L'Atelier d'Artistes",
    description:
      "Un ancien atelier de peintre rénové, classé 4 étoiles, jusqu'à 7 personnes, avec sa grande verrière ouverte sur le patio et son entrée privative.",
    href: "/hebergements/l-atelier-d-artistes",
    thumbImage: "/photos/housing/entree-artiste.jpg",
    mainImage: "/photos/housing/atelier-main.jpg",
  },
  {
    slug: "le-clos-du-petit-saint-thomas",
    name: "Le Clos du Petit Saint Thomas",
    footerName: "Le Clos",
    description:
      "La Villa Arty et l'Atelier d'Artistes réunis : jusqu'à 19 couchages et un extérieur entièrement privatisé, autour du patio du XVIIᵉ siècle.",
    href: "/hebergements/le-clos-du-petit-saint-thomas",
    thumbImage: "/photos/housing/patio.jpg",
    mainImage: "/photos/housing/clos-main.jpg",
  },
];

export const housingDetails: Record<string, HousingDetail> = {
  "la-villa-arty": {
    ...housings[0],
    tagline: "Une maison d'artistes, jusqu'à 12 personnes",
    intro:
      "La Villa Arty est une maison sur 2 niveaux à louer tout au long de l'année, classée 4 étoiles. Elle peut accueillir jusqu'à 12 personnes et possède son entrée privative. La décoration est « Arty », avec des touches artistiques fortes et un clin d'œil à nos artistes locaux. Profitez des chambres Paul Baudry, Henry Simon, Florelle…",
    storyHeading: "L'esprit Arty",
    storyBody:
      "La décoration met à l'honneur les artistes locaux, jusque dans le nom des chambres : Paul Baudry, Henry Simon, Florelle. C'est tout l'esprit de la maison.",
    designToneSubtitle:
      "Une décoration « Arty », qui fait la part belle aux artistes locaux.",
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
      "Shampooing & gel douche éco-responsables",
      "Cuisine entièrement équipée & électroménager",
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
      "Dans le bourg historique de La Garnache, sur la bande rétro-littorale vendéenne. Toutes les commodités sont accessibles à pied ; les premières plages sont à 20 minutes et le Puy du Fou à une heure.",
    galleryHeading: "La Villa Arty en images",
    galleryBlurb:
      "Le salon, les chambres d'artistes, le sauna et le patio intérieur.",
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
    tagline: "Un atelier de peintre, jusqu'à 7 personnes",
    intro:
      "L'Atelier d'Artistes est un ancien atelier de peintre aujourd'hui rénové, à louer tout au long de l'année, classé 4 étoiles. Il peut accueillir jusqu'à 7 personnes et bénéficie d'une entrée privative.",
    storyHeading: "L'esprit atelier",
    storyBody:
      "C'était l'atelier d'un peintre ; il en garde la grande verrière ouverte sur le patio. On y cuisine, on s'y retrouve, et la lumière y entre toute la journée.",
    designToneSubtitle:
      "Le caractère d'un ancien atelier de peintre, baigné de lumière par sa verrière.",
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
      "Shampooing & gel douche éco-responsables",
      "Cuisine entièrement équipée & électroménager",
      "WiFi",
      "Parking gratuit & terrasse",
    ],
    amenitiesSubtitle: "Jusqu'à 7 personnes — 2 chambres, 2 salles de bain",
    amenities: [
      { title: "Capacité", description: "jusqu'à 7 personnes (7 couchages)" },
      { title: "Chambres", description: "1 suite + 1 chambre double + 1 canapé double convertible" },
      { title: "Salles de bain", description: "2 salles de bain" },
      { title: "Verrière", description: "grande verrière donnant sur le patio" },
      { title: "Extérieur", description: "terrasse, accès au patio & parking gratuit" },
      { title: "Équipements", description: "WiFi, électroménager, buanderie, entrée privative" },
    ],
    locationHeading: "Situation",
    locationBody:
      "Dans le bourg historique de La Garnache, sur la bande rétro-littorale vendéenne. Toutes les commodités sont accessibles à pied ; les premières plages sont à 20 minutes et le Puy du Fou à une heure.",
    galleryHeading: "L'Atelier d'Artistes en images",
    galleryBlurb:
      "Le salon, la verrière, les chambres et le patio.",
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
    tagline: "Les deux gîtes réunis, jusqu'à 19 couchages",
    // TODO(content): combined "Le Clos" copy is composed from the two gîtes' real facts
    // (no dedicated source copy existed beyond reciprocal sentences) — review with owner.
    intro:
      "Le Clos du Petit Saint Thomas réunit la Villa Arty (12 couchages) et l'Atelier d'Artistes (7 couchages), reliés par le patio. Privatisez l'ensemble pour accueillir jusqu'à 19 personnes, avec un extérieur entièrement privatif.",
    storyHeading: "Deux bâtisses du XVIIᵉ siècle",
    storyBody:
      "Plus de 400 m² refaits par deux architectes locaux, qui ont cherché l'équilibre entre le charme d'antan et le confort moderne, avec une décoration artistique. Les deux bâtisses et leur patio, sans vis-à-vis, ont été pensés pour vous offrir une intimité totale.",
    designToneSubtitle:
      "Le charme d'antan et le confort moderne, autour d'un patio sans vis-à-vis.",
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
      "Shampooing & gel douche éco-responsables",
      "Deux cuisines entièrement équipées & électroménager",
      "WiFi",
      "Sauna quatre places",
      "Patio de 80 m² : plancha, brasero & grande table de jardin",
    ],
    amenitiesSubtitle: "Jusqu'à 19 couchages — extérieur entièrement privatif",
    amenities: [
      { title: "Capacité", description: "jusqu'à 19 couchages (12 + 7)" },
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
      "Le patio, les deux bâtisses et leurs espaces de vie.",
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
    title: "Sauna finlandais",
    description:
      "Un sauna finlandais quatre places, installé dans l'ancienne pièce du four à pain, avec sa salle de douche et ses WC.",
    image: "/photos/service/sauna.jpg",
  },
  {
    number: "02",
    title: "Cuisine & électroménager",
    description:
      "Chaque cuisine est équipée de façon professionnelle, avec tout l'électroménager, la vaisselle et le nécessaire de cuisine.",
    image: "/photos/service/kitchen-pro.jpg",
  },
  {
    number: "03",
    title: "Ménage",
    description:
      "Le ménage de fin de séjour est inclus dans chaque réservation. Le linge en coton (lit, toilette, torchons) et les lits faits à l'arrivée sont proposés en supplément.",
    image: "/photos/service/sink.jpg",
  },
  {
    number: "04",
    title: "Services sur mesure",
    description:
      "Paniers petit-déjeuner maison, repas à emporter, dégustation de vins, coaching sportif, massage à domicile, VTC… à réserver avant ou pendant votre séjour.",
    image: "/photos/service/breakfast.jpg",
  },
  {
    number: "05",
    title: "La privatisation",
    description:
      "Réunions de famille, mariages en petit comité, séminaires, shootings photo… privatisez le Clos pour vos événements, avec ou sans couchage.",
    image: "/photos/privatisation/meeting.jpg",
  },
];

// Paid add-ons shown on the dedicated /services page (with real prices).
export const extraServices: Service[] = [
  {
    number: "06",
    title: "Panier petit-déjeuner 100 % maison",
    description:
      "Préparé par Le Petit Saint Thomas. 12 €/pers en version sucrée, 19 €/pers en version sucrée + salée. Commande avant 10h la veille.",
    image: "/photos/service/breakfast.jpg",
  },
  {
    number: "07",
    title: "Apéritifs, repas à emporter & grillades",
    description:
      "Faits maison par le restaurant Le Petit Saint Thomas. Commande avant 12h la veille, livrés sur place.",
    image: "/photos/service/table.jpg",
  },
  {
    number: "08",
    title: "Livraison d'un panier de courses",
    description: "Avant votre arrivée, sur commande préalable.",
    image: "/photos/service/grocery.jpg",
  },
  {
    number: "09",
    title: "Dégustation de vins",
    description:
      "Créée sur mesure et animée par une professionnelle. De 2 à 19 personnes, à partir de 30 €/pers.",
    image: "/photos/service/wine.jpg",
  },
  {
    number: "10",
    title: "Massage à domicile",
    description:
      "Soin d'une heure, corps entier, à l'huile bio, réalisé par une professionnelle. 65 €/h.",
    image: "/photos/service/massage.jpg",
  },
  {
    number: "11",
    title: "Coaching sportif",
    description:
      "Renforcement musculaire, cross training ou pilates, en solo ou en groupe. 55 €/h pour un groupe d'au moins 2 personnes.",
    image: "/photos/service/sea.jpg", // TODO(content): no dedicated sport photo — placeholder
  },
];

export const allServices: Service[] = [...services, ...extraServices];

// "Activities" repurposed → Alentours (the area).
export const activities: Activity[] = [
  { slug: "plages", title: "Les plages", image: "/photos/activities/plages.jpg" },
  { slug: "puy-du-fou", title: "Le Puy du Fou", image: "/photos/activities/puy-du-fou.jpg" },
  { slug: "passage-du-gois", title: "Le passage du Gois", image: "/photos/service/gois-2.jpg" },
  { slug: "noirmoutier", title: "Les îles : Yeu et Noirmoutier", image: "/photos/activities/noirmoutier.jpg" },
  { slug: "marais-breton", title: "Le Marais Breton Vendéen", image: "/photos/activities/marais-breton-bourrine.jpg" },
  { slug: "nantes", title: "La Ville de Nantes", image: "/photos/activities/nantes.jpg" },
  { slug: "grand-air", title: "Le grand air", image: "/photos/activities/grand-air.jpg", imagePosition: "right center" },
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
      "Le Puy du Fou, plusieurs fois élu meilleur parc du monde, est à 1 h de route du Clos. Prévoyez la journée.",
  },
  {
    ...activities[2],
    tagline: "La route qui disparaît sous la mer.",
    description:
      "Le célèbre passage du Gois, qui relie le continent à l'île de Noirmoutier, est à 30 minutes. À découvrir à marée basse.",
  },
  {
    ...activities[3],
    tagline: "Cap sur les îles.",
    description:
      "Noirmoutier, ses marais salants et ses plages, à 30 minutes par le pont ou le passage du Gois ; l'île d'Yeu, plus sauvage, à une traversée en bateau depuis Fromentine.",
  },
  {
    ...activities[4],
    tagline: "Entre marais et bocage.",
    description:
      "La Garnache est bordée d'un côté par le Marais Breton Vendéen, de l'autre par le bocage, ses prairies et ses forêts. De quoi marcher des heures.",
  },
  {
    ...activities[5],
    tagline: "La cité des ducs, à 45 minutes.",
    description:
      "Le château des ducs de Bretagne, les Machines de l'île et le Jardin des plantes : Nantes se visite en une journée, à 45 minutes du Clos.",
  },
  {
    ...activities[6],
    tagline: "Marais, bocage et océan à portée de main.",
    description:
      "Entre le Marais Breton, le bocage vendéen et les plages de l'océan, les activités de plein air ne manquent pas : randonnée, vélo, balades nature, baignade et sports nautiques au fil des saisons.",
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

// /gallery page — room-grouped photo sections (full GREAU set + extra colour photos).
export const galleryByHousing: GalleryGroup[] = [
  {
    slug: "les-exterieurs",
    anchor: "les-exterieurs",
    label: "Le patio & les extérieurs",
    images: [
      { src: "/photos/gallery/optimized/couleur-patio.webp", alt: "Le patio & les extérieurs", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-jardin.webp", alt: "Le patio & les extérieurs", aspect: 1.5 },
      { src: "/photos/gallery/optimized/6- EXT-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "Le patio & les extérieurs", aspect: 0.667 },
      { src: "/photos/gallery/optimized/6- EXT-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Le patio & les extérieurs", aspect: 0.667 },
      { src: "/photos/gallery/optimized/6- EXT-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-4.webp", alt: "Le patio & les extérieurs", aspect: 0.667 },
      { src: "/photos/gallery/optimized/13-EXTENSION-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "Le patio & les extérieurs", aspect: 1.5 },
      { src: "/photos/gallery/optimized/13-EXTENSION-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-4.webp", alt: "Le patio & les extérieurs", aspect: 1.5 },
      { src: "/photos/gallery/optimized/13-EXTENSION-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-6.webp", alt: "Le patio & les extérieurs", aspect: 1.5 },
      { src: "/photos/gallery/optimized/13-EXTENSION-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-7.webp", alt: "Le patio & les extérieurs", aspect: 0.667 },
      { src: "/photos/gallery/optimized/13-EXTENSION-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-8.webp", alt: "Le patio & les extérieurs", aspect: 0.667 },
      { src: "/photos/gallery/optimized/13-EXTENSION-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE.webp", alt: "Le patio & les extérieurs", aspect: 1.5 },
    ],
  },
  {
    slug: "le-salon",
    anchor: "le-salon",
    label: "Le salon",
    images: [
      { src: "/photos/gallery/optimized/1-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-10.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/1-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-13.webp", alt: "Le salon", aspect: 1.5 },
      { src: "/photos/gallery/optimized/1-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-15.webp", alt: "Le salon", aspect: 1.5 },
      { src: "/photos/gallery/optimized/1-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-16.webp", alt: "Le salon", aspect: 1.5 },
      { src: "/photos/gallery/optimized/1-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-19.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/1-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-6.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/14-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "Le salon", aspect: 1.5 },
      { src: "/photos/gallery/optimized/14-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/14-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-5.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/14-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-10.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-11.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-12.webp", alt: "Le salon", aspect: 1.5 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-13.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Le salon", aspect: 1.5 },
      { src: "/photos/gallery/optimized/15-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-9.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/16-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/16-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/16-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-5.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/16-SALON-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE.webp", alt: "Le salon", aspect: 0.667 },
      { src: "/photos/gallery/optimized/couleur-salon-arbre.webp", alt: "Le salon", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-salon-vert.webp", alt: "Le salon", aspect: 1.5 },
    ],
  },
  {
    slug: "la-salle-a-manger",
    anchor: "la-salle-a-manger",
    label: "La salle à manger",
    images: [
      { src: "/photos/gallery/optimized/3-SAM-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "La salle à manger", aspect: 0.667 },
      { src: "/photos/gallery/optimized/3-SAM-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-11.webp", alt: "La salle à manger", aspect: 1.5 },
      { src: "/photos/gallery/optimized/3-SAM-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-14.webp", alt: "La salle à manger", aspect: 0.667 },
      { src: "/photos/gallery/optimized/3-SAM-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-16.webp", alt: "La salle à manger", aspect: 0.667 },
      { src: "/photos/gallery/optimized/3-SAM-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-4.webp", alt: "La salle à manger", aspect: 0.667 },
      { src: "/photos/gallery/optimized/3-SAM-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-5.webp", alt: "La salle à manger", aspect: 0.667 },
      { src: "/photos/gallery/optimized/3-SAM-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-6.webp", alt: "La salle à manger", aspect: 0.667 },
      { src: "/photos/gallery/optimized/couleur-sam-verte.webp", alt: "La salle à manger", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-sam-bleue.webp", alt: "La salle à manger", aspect: 1.5 },
    ],
  },
  {
    slug: "la-cuisine",
    anchor: "la-cuisine",
    label: "La cuisine",
    images: [
      { src: "/photos/gallery/optimized/4-CUISINE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "La cuisine", aspect: 1.661 },
      { src: "/photos/gallery/optimized/4-CUISINE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "La cuisine", aspect: 1.679 },
      { src: "/photos/gallery/optimized/4-CUISINE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-6.webp", alt: "La cuisine", aspect: 0.667 },
      { src: "/photos/gallery/optimized/4-CUISINE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-7.webp", alt: "La cuisine", aspect: 0.667 },
      { src: "/photos/gallery/optimized/4-CUISINE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-9.webp", alt: "La cuisine", aspect: 0.667 },
      { src: "/photos/gallery/optimized/couleur-cuisine-verte.webp", alt: "La cuisine", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-cuisine-blanche.webp", alt: "La cuisine", aspect: 1.5 },
    ],
  },
  {
    slug: "les-chambres",
    anchor: "les-chambres",
    label: "Les chambres",
    images: [
      { src: "/photos/gallery/optimized/8-CHAMBRE 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/8-CHAMBRE 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-13.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/8-CHAMBRE 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-14.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/8-CHAMBRE 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/8-CHAMBRE 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-9.webp", alt: "Les chambres", aspect: 1.5 },
      { src: "/photos/gallery/optimized/10-CHAMBRE2- 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/10-CHAMBRE2- 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-11.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/10-CHAMBRE2- 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-13.webp", alt: "Les chambres", aspect: 1.5 },
      { src: "/photos/gallery/optimized/10-CHAMBRE2- 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/10-CHAMBRE2- 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-5.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/10-CHAMBRE2- 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-7.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/11-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/11-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-11.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/11-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/11-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/11-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-9.webp", alt: "Les chambres", aspect: 1.5 },
      { src: "/photos/gallery/optimized/12-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "Les chambres", aspect: 1.822 },
      { src: "/photos/gallery/optimized/12-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-2.webp", alt: "Les chambres", aspect: 1.5 },
      { src: "/photos/gallery/optimized/12-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/12-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-5.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/12-CHAMBRE 3-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-6.webp", alt: "Les chambres", aspect: 0.667 },
      { src: "/photos/gallery/optimized/couleur-chambre-orange.webp", alt: "Les chambres", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-chambre-bleue.webp", alt: "Les chambres", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-chambre-rayures.webp", alt: "Les chambres", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-chambre-enfant.webp", alt: "Les chambres", aspect: 1.5 },
    ],
  },
  {
    slug: "les-salles-de-bain",
    anchor: "les-salles-de-bain",
    label: "Les salles de bain",
    images: [
      { src: "/photos/gallery/optimized/9-SDB 1-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "Les salles de bain", aspect: 0.667 },
      { src: "/photos/gallery/optimized/couleur-sdb-bleue.webp", alt: "Les salles de bain", aspect: 1.5 },
      { src: "/photos/gallery/optimized/couleur-sdb-rayures.webp", alt: "Les salles de bain", aspect: 1.5 },
    ],
  },
  {
    slug: "le-sauna",
    anchor: "le-sauna",
    label: "Le sauna",
    images: [
      { src: "/photos/gallery/optimized/5-SAUNA-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "Le sauna", aspect: 0.667 },
      { src: "/photos/gallery/optimized/5-SAUNA-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-4.webp", alt: "Le sauna", aspect: 0.667 },
      { src: "/photos/gallery/optimized/5-SAUNA-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-5.webp", alt: "Le sauna", aspect: 0.667 },
      { src: "/photos/gallery/optimized/5-SAUNA-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-6.webp", alt: "Le sauna", aspect: 0.667 },
      { src: "/photos/gallery/optimized/couleur-sauna.webp", alt: "Le sauna", aspect: 1.5 },
    ],
  },
  {
    slug: "l-entree",
    anchor: "l-entree",
    label: "L'entrée & l'étage",
    images: [
      { src: "/photos/gallery/optimized/2-ENTREE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/2-ENTREE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-10.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/2-ENTREE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-12.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/2-ENTREE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/2-ENTREE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-4.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/2-ENTREE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-9.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/7- ETAGE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-1.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/7- ETAGE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-3.webp", alt: "L'entrée & l'étage", aspect: 1.5 },
      { src: "/photos/gallery/optimized/7- ETAGE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-5.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
      { src: "/photos/gallery/optimized/7- ETAGE-LE CLOS ST THOMAS-GREAU-PHOTOGRAPHIE-6.webp", alt: "L'entrée & l'étage", aspect: 0.667 },
    ],
  },
];

export const faqs = [
  {
    q: "Quelle est la capacité des hébergements ?",
    a: "La Villa Arty accueille jusqu'à 12 personnes, l'Atelier d'Artistes jusqu'à 7, et le Clos complet (les deux réunis) jusqu'à 19 couchages.",
  },
  {
    q: "À quelle heure se font l'arrivée et le départ ?",
    a: "L'arrivée se fait à partir de 15h et le départ avant 10h. Pensez à nous prévenir en cas d'arrivée tardive.",
  },
  {
    q: "Le linge et les produits de bain sont-ils fournis ?",
    a: "Les produits de bain éco-responsables (gel douche, savon, shampooing) sont inclus. Le linge en coton (draps, serviettes, torchons) et les lits faits à l'arrivée sont proposés en supplément.",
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
    a: "Oui. Le Clos, la Villa Arty et l'Atelier d'Artistes se privatisent pour vos événements privés ou professionnels, avec ou sans couchage : à la demi-journée, à la journée ou pour une ou plusieurs nuitées.",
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
  address: "16 Grand Rue, 85710 La Garnache",
  email: "contact@leclosdupetitsaintthomas.com",
  emailHref: "mailto:contact@leclosdupetitsaintthomas.com",
  phone: "02 51 49 05 99",
  phoneHref: "tel:+33251490599",
};

export const sitemapLinks: FooterLink[] = [
  { label: "Accueil", href: "/" },
  { label: "À propos", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Activités", href: "/activities" },
  { label: "Galerie", href: "/gallery" },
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
