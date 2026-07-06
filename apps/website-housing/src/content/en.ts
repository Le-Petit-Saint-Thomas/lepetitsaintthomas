import type { Activity, FooterLink, GalleryImage, Housing, Service } from "@/types/content";
import type {
  ActivityDetail,
  GalleryGroup,
  HousingDetail,
  SiteContent,
} from "./types";

// Le Clos du Petit Saint Thomas — English content.
// Translated from the canonical French module (./fr); structure mirrors fr.ts exactly.
// Filler written to fill rich template sections is marked TODO(content).

export const housings: Housing[] = [
  {
    slug: "la-villa-arty",
    name: "La Villa Arty",
    description:
      "A 4-star, two-storey house for up to 12 guests, with an \"Arty\" decor inspired by local artists. It has its own sauna and a private entrance.",
    href: "/hebergements/la-villa-arty",
    thumbImage: "/photos/housing/arty-thumb.jpg",
    mainImage: "/photos/housing/arty-main.jpg",
  },
  {
    slug: "l-atelier-d-artistes",
    name: "L'Atelier d'Artistes",
    description:
      "A renovated former painter's studio, rated 4 stars, for up to 7 guests, with its large glass roof opening onto the courtyard, its Nordic bath and its own private entrance.",
    href: "/hebergements/l-atelier-d-artistes",
    thumbImage: "/photos/housing/entree-artiste.jpg",
    mainImage: "/photos/housing/atelier-main.jpg",
  },
  {
    slug: "le-clos-du-petit-saint-thomas",
    name: "Le Clos du Petit Saint Thomas",
    footerName: "Le Clos",
    description:
      "La Villa Arty and L'Atelier d'Artistes brought together: up to 19 beds and a fully private outdoor space, set around the 17th-century courtyard.",
    href: "/hebergements/le-clos-du-petit-saint-thomas",
    thumbImage: "/photos/housing/patio.jpg",
    mainImage: "/photos/housing/clos-main.jpg",
  },
];

export const housingDetails: Record<string, HousingDetail> = {
  "la-villa-arty": {
    ...housings[0],
    tagline: "A charming villa, for up to 12 guests",
    intro:
      "La Villa Arty is a two-storey house available to rent all year round and rated 4 stars. It sleeps up to 12 guests and has its own private entrance. The decor is \"Arty\", with artistic touches and a nod to our local artists. The bedrooms are named after Paul Baudry, Henri Murail, Cécile Sauvage and Florelle.",
    storyHeading: "The Arty spirit",
    storyBody:
      "The decor draws on artists from the Vendée, right down to the names of the bedrooms: Paul Baudry, Henri Murail, Cécile Sauvage, Florelle. That is the spirit of the house.",
    designToneSubtitle:
      "An \"Arty\" decor inspired by local artists.",
    rooms: [
      {
        count: "4",
        name: "double bedrooms",
        description:
          "Spacious and light-filled, each with its own bathroom, including the Paul Baudry, Henri Murail, Cécile Sauvage and Florelle bedrooms, reached upstairs by an old wooden staircase overlooking the courtyard.",
      },
      {
        count: "1",
        name: "living room & dining room",
        description:
          "On the ground floor, a cosy living room with two double sofa beds and a welcoming dining room that can seat up to 30 guests.",
      },
      {
        count: "1",
        name: "fully equipped kitchen",
        description: "Everything you need to cook and gather together.",
      },
      {
        count: "1",
        name: "four-person sauna",
        description:
          "Set in the old wood-fired oven room, with its own shower room and WC.",
      },
    ],
    roomFeaturesTitle: "At your disposal:",
    roomFeatures: [
      "Eco-friendly shampoo & shower gel",
      "Fully equipped kitchen & appliances",
      "WiFi & smart TV",
      "Free parking",
      "Garden shared with L'Atelier d'Artistes",
      "Laundry room",
      "Bed and bath linen provided at extra charge",
    ],
    amenitiesSubtitle: "Up to 12 guests, 4 bedrooms, 5 bathrooms",
    amenities: [
      { title: "Bedrooms", description: "4 double bedrooms + 2 double sofa beds + 1 baby cot" },
      { title: "Bathrooms", description: "4 shower rooms, 1 bathroom, 3 WCs" },
      { title: "Sauna", description: "1 four-person sauna" },
      { title: "Outdoors", description: "garden, tables, chairs, fire pit, professional plancha grill, parasols, deckchairs" },
      { title: "Amenities", description: "WiFi, smart TV, smart speaker, oven, microwave, coffee machine, kettle, toaster, dishwasher, fridge, freezer, kitchenware, cleaning kit, washing machine, tumble dryer, hairdryer" },
    ],
    locationHeading: "Location",
    locationBody:
      "In the historic village of La Garnache, on Vendée's near-coastal belt. Every amenity is within walking distance (bakery, supermarket, restaurant, pharmacy, tobacconist…).",
    galleryHeading: "La Villa Arty in pictures",
    galleryBlurb:
      "The living room, the artists' bedrooms, the sauna and the inner courtyard.",
    galleryImages: [
      { src: "/photos/housing/entree-arty.jpg", alt: "Entrance to La Villa Arty" },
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
    tagline: "A former painter's studio, for up to 7 guests",
    intro:
      "L'Atelier d'Artistes is a former painter's studio, now renovated, available to rent all year round and rated 4 stars. It sleeps up to 7 guests and has its own private entrance.",
    storyHeading: "The studio spirit",
    storyBody:
      "It was once a painter's studio, and it keeps the large glass roof that opens onto the courtyard, for an unmatched indoor-outdoor feel.",
    designToneSubtitle:
      "The character of a former painter's studio, lit by its glass roof.",
    rooms: [
      {
        count: "1",
        name: "spacious suite",
        description: "Upstairs, a double bedroom with a baby cot, with its own bathroom.",
      },
      {
        count: "1",
        name: "triple bedroom",
        description: "Also upstairs, a bedroom with 3 single beds, ideal for children for example.",
      },
      {
        count: "1",
        name: "living room & glass roof",
        description:
          "On the ground floor, a cosy living room with a double sofa bed and a large glass roof overlooking the courtyard, for cooking and gathering together.",
      },
      {
        count: "1",
        name: "outdoor Nordic bath",
        description:
          "Under the elder tree, unwind in the wood-fired Nordic bath, seating 4 to 6.",
      },
      {
        count: "1",
        name: "shower room & laundry",
        description: "A shower room with WC and a laundry room complete the setup.",
      },
    ],
    roomFeaturesTitle: "At your disposal:",
    roomFeatures: [
      "Eco-friendly shampoo & shower gel",
      "Fully equipped kitchen & appliances",
      "WiFi & smart TV",
      "Free parking",
      "Garden shared with La Villa Arty",
      "Laundry room",
      "Bed and bath linen provided at extra charge",
    ],
    amenitiesSubtitle: "Up to 7 guests, 2 bedrooms, 2 bathrooms",
    amenities: [
      { title: "Bedrooms", description: "1 double bedroom with baby cot + 1 triple bedroom + 1 double sofa bed" },
      { title: "Bathrooms", description: "2 shower rooms, 1 WC" },
      { title: "Nordic bath", description: "1 outdoor Nordic bath, seating 4 to 6" },
      { title: "Outdoors", description: "garden, tables, chairs, fire pit, professional plancha grill, parasols, deckchairs" },
      { title: "Amenities", description: "WiFi, smart TV, smart speaker, oven, microwave, coffee machine, kettle, toaster, dishwasher, fridge, freezer, kitchenware, cleaning kit, washing machine, tumble dryer, hairdryer" },
    ],
    locationHeading: "Location",
    locationBody:
      "In the historic village of La Garnache, on Vendée's near-coastal belt. Every amenity is within walking distance (bakery, supermarket, restaurant, pharmacy, tobacconist…).",
    galleryHeading: "L'Atelier d'Artistes in pictures",
    galleryBlurb:
      "The living room, the glass roof, the bedrooms and the courtyard.",
    galleryImages: [
      { src: "/photos/housing/entree-artiste.jpg", alt: "Entrance to L'Atelier d'Artistes" },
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
    heroWelcome: "Welcome to the",
    heroName: "Clos du Petit Saint Thomas",
    tagline: "Both gîtes together, sleeping up to 19",
    // TODO(content): combined "Le Clos" copy is composed from the two gîtes' real facts
    // (no dedicated source copy existed beyond reciprocal sentences) — review with owner.
    intro:
      "Le Clos du Petit Saint Thomas brings together La Villa Arty (12 beds) and L'Atelier d'Artistes (7 beds), linked by the courtyard. Book the whole property for up to 19 guests, with a fully private outdoor space.",
    storyHeading: "Two 17th-century buildings",
    storyBody:
      "More than 400 m² renovated by two local architects, who wanted to keep the old-world charm while adding modern comfort and an artistic decor. The two buildings and their courtyard, with no overlooking neighbours, were designed to give you complete privacy.",
    designToneSubtitle:
      "Old-world charm and modern comfort, around a courtyard with no overlooking neighbours.",
    rooms: [
      {
        count: "6",
        name: "bedrooms",
        description:
          "4 bedrooms in La Villa Arty and 2 in L'Atelier d'Artistes, each with its own bathroom.",
      },
      {
        count: "1",
        name: "150 m² courtyard",
        description:
          "A paved, leafy inner courtyard with no overlooking neighbours, linking the two buildings: plancha grill, fire pit, Nordic bath and large garden table.",
      },
      {
        count: "1",
        name: "four-person sauna",
        description: "In La Villa Arty, set in the old wood-fired oven room.",
      },
      {
        count: "1",
        name: "outdoor Nordic bath",
        description:
          "Under the elder tree, unwind in the wood-fired Nordic bath, seating 4 to 6.",
      },
      {
        count: "2",
        name: "living rooms & equipped kitchens",
        description:
          "Each house has its own living room, its own fully equipped kitchen and its own private entrance.",
      },
    ],
    roomFeaturesTitle: "At your disposal:",
    roomFeatures: [
      "Eco-friendly shampoo & shower gel",
      "Two fully equipped kitchens & appliances",
      "WiFi & smart TV",
      "Free parking",
      "150 m² courtyard: plancha grill, fire pit, Nordic bath & large garden table",
      "Laundry room",
      "Bed and bath linen provided at extra charge",
    ],
    amenitiesSubtitle: "Sleeps up to 19, fully private outdoor space",
    amenities: [
      { title: "Bedrooms", description: "5 double bedrooms + 1 triple bedroom + 3 double sofa beds + 2 baby cots" },
      { title: "Bathrooms", description: "7 bathrooms (5 + 2)" },
      { title: "Sauna", description: "1 four-person sauna in La Villa Arty" },
      { title: "Nordic bath", description: "1 outdoor Nordic bath, seating 4 to 6" },
      { title: "Outdoors", description: "tables, chairs, fire pit, professional plancha grill, parasols, deckchairs, free parking" },
      { title: "Amenities", description: "WiFi, smart TVs, smart speakers, ovens, microwaves, coffee machines, kettles, toasters, dishwashers, fridges, freezers, kitchenware, cleaning kit, washing machine, tumble dryer, hairdryer" },
    ],
    locationHeading: "Location",
    locationBody:
      "Right in the village of La Garnache, on a quiet street with no overlooking neighbours, with two independent entrances. Every amenity is within walking distance (bakery, supermarket, restaurant, pharmacy, tobacconist…).",
    galleryHeading: "Le Clos in pictures",
    galleryBlurb:
      "The courtyard, the two buildings and their living spaces.",
    galleryImages: [
      { src: "/photos/housing/patio.jpg", alt: "The courtyard of Le Clos" },
      { src: "/photos/housing/patio-gallery1.jpg", alt: "The courtyard" },
      { src: "/photos/housing/patio-gallery2.jpg", alt: "The courtyard" },
      { src: "/photos/housing/patio-gallery3.jpg", alt: "The courtyard" },
      { src: "/photos/housing/entree-arty.jpg", alt: "La Villa Arty" },
      { src: "/photos/housing/entree-artiste.jpg", alt: "L'Atelier d'Artistes" },
      { src: "/photos/housing/patio-gallery4.jpg", alt: "The courtyard" },
    ],
  },
};

// Home "Services" section — 4 cards summarising what's included / on offer.
export const services: Service[] = [
  {
    number: "01",
    title: "Finnish sauna",
    description:
      "A four-person Finnish sauna, set in the old bread-oven room, with its own shower room and toilet.",
    image: "/photos/service/sauna.jpg",
  },
  {
    number: "02",
    title: "Kitchen & appliances",
    description:
      "Each kitchen is fitted to professional standards, with all the appliances, crockery and cookware you need.",
    image: "/photos/service/kitchen-pro.jpg",
  },
  {
    number: "03",
    title: "Housekeeping",
    description:
      "End-of-stay cleaning is included with every booking. Cotton bedding, towels and tea towels, plus having the beds made up, are available at an extra charge.",
    image: "/photos/service/sink.jpg",
  },
  {
    number: "04",
    title: "Private hire",
    description:
      "Family gatherings, intimate weddings, seminars, photo shoots… book the whole of Le Clos for your events, with or without overnight stays.",
    image: "/photos/privatisation/shooting-photo.webp",
  },
];

// "À la carte" services shown on the dedicated /services page. Each entry's
// detailImages point to the matching page of the printed services menu (EN
// versions here, FR ones in fr.ts), shown in a "See more" popup.
export const extraServices: Service[] = [
  {
    number: "05",
    title: "Breakfast basket",
    description: "Homemade by Le Petit Saint Thomas.",
    image: "/photos/service/petit-dejeuner.webp",
    detailImages: ["/photos/services/menus/petit-dejeuner-en.webp"],
  },
  {
    number: "06",
    title: "Aperitifs & meals",
    description:
      "Aperitifs, casseroles to share, organic plancha & BBQ… homemade by Le Petit Saint Thomas.",
    image: "/photos/service/aperitifs-brunch.webp",
    detailImages: [
      "/photos/services/menus/aperitif-en.webp",
      "/photos/services/menus/cocotte-en.webp",
      "/photos/services/menus/plancha-en.webp",
      "/photos/services/menus/sucre-en.webp",
    ],
  },
  {
    number: "07",
    title: "Beverages",
    description: "With or without alcohol.",
    image: "/photos/service/boissons-jars.webp",
    detailImages: [
      "/photos/services/menus/vins-en.webp",
      "/photos/services/menus/cocktails-en.webp",
    ],
  },
  {
    number: "08",
    title: "Wine tasting",
    description:
      "Tailor-made and hosted by a professional. From 4 guests.",
    image: "/photos/service/degustation-sarah.webp",
    detailImages: ["/photos/services/menus/degustation-en.webp"],
  },
  {
    number: "09",
    title: "Sports session",
    description:
      "Strength training, cross training or pilates, solo or in a group, hosted at home by Layla.",
    image: "/photos/service/cours-de-sport-layla-v4.webp",
    detailImages: ["/photos/services/menus/sport-en.webp"],
  },
  {
    number: "10",
    title: "At-home massage",
    description:
      "A one-hour full-body energetic treatment with organic oil, by Laurence.",
    image: "/photos/service/massage.jpg",
    detailImages: ["/photos/services/menus/massage-en.webp"],
  },
];

export const allServices: Service[] = [...services, ...extraServices];

// "Activities" repurposed → Alentours (the area).
export const activities: Activity[] = [
  { slug: "plages", title: "The beaches", image: "/photos/activities/plages.jpg" },
  { slug: "puy-du-fou", title: "Puy du Fou", image: "/photos/activities/puy-du-fou.jpg" },
  { slug: "passage-du-gois", title: "The Passage du Gois", image: "/photos/service/gois-2.jpg" },
  { slug: "noirmoutier", title: "The islands: Yeu and Noirmoutier", image: "/photos/activities/noirmoutier.jpg" },
  { slug: "marais-breton", title: "The Marais Breton Vendéen", image: "/photos/activities/marais-breton-bourrine.jpg" },
  { slug: "nantes", title: "The city of Nantes", image: "/photos/activities/nantes.jpg" },
  { slug: "grand-air", title: "The great outdoors", image: "/photos/activities/grand-air-plage-la-terriere.webp", imagePosition: "right center" },
];

export const activityDetails: ActivityDetail[] = [
  {
    ...activities[0],
    tagline: "20 minutes from the nearest beaches.",
    description:
      "Saint-Jean-de-Monts 20 min away, the port of Saint-Gilles-Croix-de-Vie 25 min, the island of Noirmoutier and its Passage du Gois 30 min, the bay of Les Sables-d'Olonne 1 hr.",
  },
  {
    ...activities[1],
    tagline: "The great park an hour away.",
    description:
      "Puy du Fou, voted best park in the world several times over, is a 1-hour drive from Le Clos. Plan a full day for it.",
  },
  {
    ...activities[2],
    tagline: "The road that vanishes under the sea.",
    description:
      "The famous Passage du Gois, which links the mainland to the island of Noirmoutier, is 30 minutes away. Go at low tide, when the road is clear of the sea.",
  },
  {
    ...activities[3],
    tagline: "Off to the islands.",
    description:
      "Noirmoutier, with its salt marshes and beaches, 30 minutes away by bridge or via the Passage du Gois; the wilder Île d'Yeu, a boat crossing from Fromentine.",
  },
  {
    ...activities[4],
    tagline: "Between marshland and bocage.",
    description:
      "La Garnache is bordered on one side by the Marais Breton Vendéen and on the other by the bocage with its meadows and woodlands, good country for walking.",
  },
  {
    ...activities[5],
    tagline: "The city of the Dukes, 45 minutes away.",
    description:
      "The Château des ducs de Bretagne, the Machines de l'île and the Jardin des plantes: Nantes makes an easy day out, 45 minutes from Le Clos.",
  },
  {
    ...activities[6],
    tagline: "Marsh, bocage and ocean within easy reach.",
    description:
      "Between the Marais Breton, the Vendée bocage and the ocean beaches, there's no shortage of outdoor activities: hiking, cycling, nature walks, swimming and water sports through the seasons.",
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
  { src: "/photos/gallery/optimized/salon-clos.webp", alt: "The living room of Le Clos" },
];

// /gallery page — rooms grouped by housing (Villa Arty, Atelier d'Artistes, Le Clos).
export const galleryByHousing: GalleryGroup[] = [
  {
    slug: "arty-salon",
    anchor: "arty-salon",
    label: "Living room",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-01-1.webp", alt: "Living room — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-01-2.webp", alt: "Living room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-01-3.webp", alt: "Living room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-01-4.webp", alt: "Living room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-01-5.webp", alt: "Living room — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-01-6.webp", alt: "Living room — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-01-7.webp", alt: "Living room — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-01-8.webp", alt: "Living room — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-entree",
    anchor: "arty-entree",
    label: "Entrance",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-02-1.webp", alt: "Entrance — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-02-2.webp", alt: "Entrance — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-02-3.webp", alt: "Entrance — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-02-4.webp", alt: "Entrance — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-02-5.webp", alt: "Entrance — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-02-6.webp", alt: "Entrance — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-salle-a-manger",
    anchor: "arty-salle-a-manger",
    label: "Dining room",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-03-1.webp", alt: "Dining room — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-03-2.webp", alt: "Dining room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-03-3.webp", alt: "Dining room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-03-4.webp", alt: "Dining room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-03-5.webp", alt: "Dining room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-03-6.webp", alt: "Dining room — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-03-7.webp", alt: "Dining room — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-03-8.webp", alt: "Dining room — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-cuisine",
    anchor: "arty-cuisine",
    label: "Kitchen",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-04-1.webp", alt: "Kitchen — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-04-2.webp", alt: "Kitchen — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-04-3.webp", alt: "Kitchen — Villa Arty", aspect: 1.661 },
      { src: "/photos/gallery/sorted/gallery-04-4.webp", alt: "Kitchen — Villa Arty", aspect: 1.679 },
      { src: "/photos/gallery/sorted/gallery-04-5.webp", alt: "Kitchen — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-04-6.webp", alt: "Kitchen — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-04-7.webp", alt: "Kitchen — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-sauna",
    anchor: "arty-sauna",
    label: "Sauna",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-05-1.webp", alt: "Sauna — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-05-2.webp", alt: "Sauna — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-05-3.webp", alt: "Sauna — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-05-4.webp", alt: "Sauna — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-05-5.webp", alt: "Sauna — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-05-6.webp", alt: "Sauna — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-05-7.webp", alt: "Sauna — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-palier",
    anchor: "arty-palier",
    label: "Landing",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-07-1.webp", alt: "Landing — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-07-2.webp", alt: "Landing — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-07-3.webp", alt: "Landing — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-07-4.webp", alt: "Landing — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-chambre-florelle",
    anchor: "arty-chambre-florelle",
    label: "Florelle bedroom",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-08-1.webp", alt: "Florelle bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-08-2.webp", alt: "Florelle bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-08-3.webp", alt: "Florelle bedroom — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-08-4.webp", alt: "Florelle bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-08-5.webp", alt: "Florelle bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-08-6.webp", alt: "Florelle bedroom — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-08-7.webp", alt: "Florelle bedroom — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-chambre-baudry",
    anchor: "arty-chambre-baudry",
    label: "Baudry bedroom",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-10-1.webp", alt: "Baudry bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-10-2.webp", alt: "Baudry bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-10-3.webp", alt: "Baudry bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-10-4.webp", alt: "Baudry bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-10-5.webp", alt: "Baudry bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-10-6.webp", alt: "Baudry bedroom — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-10-7.webp", alt: "Baudry bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-10-8.webp", alt: "Baudry bedroom — Villa Arty", aspect: 1.5 },
    ],
  },
  {
    slug: "arty-chambre-murail",
    anchor: "arty-chambre-murail",
    label: "Murail bedroom",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-11-1.webp", alt: "Murail bedroom — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-11-2.webp", alt: "Murail bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-11-3.webp", alt: "Murail bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-11-4.webp", alt: "Murail bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-11-5.webp", alt: "Murail bedroom — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-11-6.webp", alt: "Murail bedroom — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "arty-chambre-sauvage",
    anchor: "arty-chambre-sauvage",
    label: "Sauvage bedroom",
    axis: "Villa Arty",
    images: [
      { src: "/photos/gallery/sorted/gallery-12-1.webp", alt: "Sauvage bedroom — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-12-2.webp", alt: "Sauvage bedroom — Villa Arty", aspect: 1.822 },
      { src: "/photos/gallery/sorted/gallery-12-3.webp", alt: "Sauvage bedroom — Villa Arty", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-12-4.webp", alt: "Sauvage bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-12-5.webp", alt: "Sauvage bedroom — Villa Arty", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-12-6.webp", alt: "Sauvage bedroom — Villa Arty", aspect: 0.667 },
    ],
  },
  {
    slug: "atelier-cuisine",
    anchor: "atelier-cuisine",
    label: "Kitchen",
    axis: "Atelier d'Artistes",
    images: [
      { src: "/photos/gallery/sorted/gallery-13-1.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-13-2.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-13-3.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-13-4.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-13-5.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-13-6.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-13-7.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-13-8.webp", alt: "Kitchen — Atelier d'Artistes", aspect: 1.5 },
    ],
  },
  {
    slug: "atelier-salon",
    anchor: "atelier-salon",
    label: "Living room",
    axis: "Atelier d'Artistes",
    images: [
      { src: "/photos/gallery/sorted/gallery-14-1.webp", alt: "Living room — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-14-2.webp", alt: "Living room — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-14-3.webp", alt: "Living room — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-14-4.webp", alt: "Living room — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-14-5.webp", alt: "Living room — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-14-6.webp", alt: "Living room — Atelier d'Artistes", aspect: 0.667 },
    ],
  },
  {
    slug: "atelier-chambre-de-fauveau",
    anchor: "atelier-chambre-de-fauveau",
    label: "De Fauveau bedroom",
    axis: "Atelier d'Artistes",
    images: [
      { src: "/photos/gallery/sorted/gallery-15-1.webp", alt: "De Fauveau bedroom — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-15-2.webp", alt: "De Fauveau bedroom — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-15-3.webp", alt: "De Fauveau bedroom — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-15-4.webp", alt: "De Fauveau bedroom — Atelier d'Artistes", aspect: 0.667 },
    ],
  },
  {
    slug: "atelier-chambre-simon",
    anchor: "atelier-chambre-simon",
    label: "Simon bedroom",
    axis: "Atelier d'Artistes",
    images: [
      { src: "/photos/gallery/sorted/gallery-16-1.webp", alt: "Simon bedroom — Atelier d'Artistes", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-16-2.webp", alt: "Simon bedroom — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-16-3.webp", alt: "Simon bedroom — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-16-4.webp", alt: "Simon bedroom — Atelier d'Artistes", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-16-5.webp", alt: "Simon bedroom — Atelier d'Artistes", aspect: 1.5 },
    ],
  },
  {
    slug: "clos-jardin",
    anchor: "clos-jardin",
    label: "Garden",
    axis: "Le Clos",
    images: [
      { src: "/photos/gallery/sorted/gallery-06-1.webp", alt: "Garden — Le Clos", aspect: 0.75 },
      { src: "/photos/gallery/sorted/gallery-06-2.webp", alt: "Garden — Le Clos", aspect: 0.75 },
      { src: "/photos/gallery/sorted/gallery-06-3.webp", alt: "Garden — Le Clos", aspect: 0.75 },
      { src: "/photos/gallery/sorted/gallery-06-4.webp", alt: "Garden — Le Clos", aspect: 0.75 },
      { src: "/photos/gallery/sorted/gallery-06-5.webp", alt: "Garden — Le Clos", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-06-6.webp", alt: "Garden — Le Clos", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-06-7.webp", alt: "Garden — Le Clos", aspect: 0.667 },
      { src: "/photos/gallery/sorted/gallery-06-8.webp", alt: "Garden — Le Clos", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-06-9.webp", alt: "Garden — Le Clos", aspect: 1.5 },
      { src: "/photos/gallery/sorted/gallery-06-10.webp", alt: "Garden — Le Clos", aspect: 0.75 },
    ],
  },
  {
    slug: "clos-entrees-privatives",
    anchor: "clos-entrees-privatives",
    label: "Private entrances",
    axis: "Le Clos",
    images: [
      { src: "/photos/gallery/sorted/gallery-17-1.webp", alt: "Private entrances — Le Clos", aspect: 0.75 },
      { src: "/photos/gallery/sorted/gallery-17-2.webp", alt: "Private entrances — Le Clos", aspect: 0.75 },
      { src: "/photos/gallery/sorted/gallery-17-3.webp", alt: "Private entrances — Le Clos", aspect: 0.75 },
    ],
  },
];

export const faqs = [
  {
    q: "How many guests can the accommodations sleep?",
    a: "La Villa Arty sleeps up to 12 guests, L'Atelier d'Artistes up to 7, and the full Clos (both together) up to 19.",
  },
  {
    q: "What are the check-in and check-out times?",
    a: "Check-in is from 3pm and check-out is before 10am. If no one is booked just before or after your stay, we're happy to be flexible on these times, just ask.",
  },
  {
    q: "Are linen and bath products provided?",
    a: "Eco-friendly bath products (shower gel, soap, shampoo) are included. Cotton bedding, towels and tea towels, plus having the beds made up, are available at an extra charge.",
  },
  {
    q: "Is housekeeping included?",
    a: "The cleaning fee is payable separately at the time of booking. For stays of more than 10 days, an additional clean is included.",
  },
  {
    q: "How much is the security deposit?",
    a: "A deposit of €2,000 is required per building (La Villa Arty or L'Atelier d'Artistes), so €4,000 for the full Clos.",
  },
  {
    q: "Can the property be hired privately for an event?",
    a: "Yes. Le Clos, La Villa Arty and L'Atelier d'Artistes can be hired privately for your personal or professional events, with or without overnight stays. Book by the half-day, the day, or for one or more nights.",
  },
  {
    q: "Is WiFi available?",
    a: "Yes, WiFi is available in both accommodations.",
  },
  {
    q: "Is there parking?",
    a: "Two free public car parks are located nearby.",
  },
  {
    q: "Are there facilities for children?",
    a: "La Villa Arty and L'Atelier d'Artistes each have a baby cot. We can also provide booster seats and a high chair. A few games are available too.",
  },
  {
    q: "Can we cook on site?",
    a: "We leave out oil, vinegar, salt, pepper, pasta, rice, sugar, coffee, tea and more… You have the basics you need to cook! There's plenty of crockery — we've thought of everything, so you won't be short of a thing.",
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
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Services", href: "/services" },
  { label: "Activities", href: "/activities" },
  { label: "Gallery", href: "/gallery" },
  { label: "Contact", href: "/contact" },
];

export const socialLinks: FooterLink[] = [
  { label: "Facebook", href: "https://www.facebook.com/leclosdupetitsaintthomas", external: true },
  { label: "Instagram", href: "https://www.instagram.com/leclosdupetitsaintthomas/", external: true },
];

export const en: SiteContent = {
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
