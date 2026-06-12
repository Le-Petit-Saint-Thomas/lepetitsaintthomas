import { HomeHero } from "@/components/home/HomeHero";
import { BrandBand } from "@/components/home/BrandBand";
import { FeatureCards } from "@/components/home/FeatureCards";
import { FeatureRow, type FeatureRowProps } from "@/components/home/FeatureRow";
import { ReservationFormSection } from "@/components/ReservationFormSection";
import { SITE_URL, DEFAULT_OG_IMAGE, toAbsoluteUrl } from "@/config/site";

// schema.org "Restaurant" JSON-LD — identical to the legacy StructuredData
// component, rendered here so the modernized home page keeps its rich result.
const restaurantSchema = {
  "@context": "https://schema.org",
  "@type": "Restaurant",
  name: "Le Petit Saint Thomas",
  description:
    "Restaurant gastronomique BIB Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100% fait-maison, produits locaux et de saison.",
  image: toAbsoluteUrl(DEFAULT_OG_IMAGE),
  url: SITE_URL,
  telephone: "+33251490599",
  email: "contact@lepetitsaintthomas.com",
  servesCuisine: "Française",
  priceRange: "€€€",
  acceptsReservations: "True",
  hasMenu: toAbsoluteUrl("/menu"),
  address: {
    "@type": "PostalAddress",
    streetAddress: "25 rue de Lattre de Tassigny",
    addressLocality: "La Garnache",
    postalCode: "85710",
    addressRegion: "Vendée",
    addressCountry: "FR",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: 46.8895223,
    longitude: -1.8336858,
  },
  openingHoursSpecification: [
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "12:15",
      closes: "13:45",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Wednesday", "Thursday", "Friday", "Saturday"],
      opens: "19:30",
      closes: "21:00",
    },
    {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: "Sunday",
      opens: "12:15",
      closes: "13:45",
    },
  ],
  sameAs: [
    "https://www.facebook.com/LePetitSaintThomas/",
    "https://www.instagram.com/lepetitsaintthomas/",
    "https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html",
  ],
};

const ROWS: FeatureRowProps[] = [
  {
    title: "Restaurant le Petit Saint Thomas",
    image: {
      src: "/photos/home/david-magali.png",
      alt: "David et Magali, propriétaires du Petit Saint Thomas",
      width: 496,
      height: 467,
    },
    paragraphs: [
      "Un restaurant gastronomique en Vendée niché au coeur de la bande rétro-littorale vendéenne, entre Noirmoutier et Nantes.",
      "Restaurant BIB Michelin et Maître Restaurateur, Le Petit Saint Thomas travaille des produits locaux, de saison et 100% fait-maison.",
    ],
    ctas: [
      { label: "En savoir plus", href: "/about" },
      {
        label: "Réserver une table au restaurant",
        href: "/booking?type=restaurant",
        primary: true,
      },
    ],
    reverse: false,
    tinted: true,
  },
  {
    title: "Traiteur le Petit Saint Thomas",
    image: {
      src: "/photos/home/catering.png",
      alt: "Prestation traiteur du Petit Saint Thomas",
      width: 491,
      height: 466,
    },
    paragraphs: [
      "A la recherche d’un traiteur mariage sur-mesure ? Découvrez nos prestations traiteur en Vendée et en Loire-Atlantique. Mariages, anniversaires, événements professionnels, événements particuliers… Confiez-nous vos plus beaux moments.",
    ],
    ctas: [{ label: "En savoir plus", href: "/catering" }],
    reverse: true,
    tinted: false,
  },
  {
    title: "Les Hébergements du Petit Saint Thomas",
    image: {
      src: "/photos/home/villa.png",
      alt: "Les hébergements du Clos du Petit Saint Thomas",
      width: 491,
      height: 466,
    },
    paragraphs: [
      "Niché au cœur du bourg historique de la Garnache, le Clos du Petit Saint Thomas vous accueille dans un cadre intimiste et haut de gamme de plus de 400m2. Jusqu’à 18 couchages à louer ou privatiser pour des évènements, retrouvailles, vacances…",
    ],
    ctas: [
      {
        label: "En savoir plus",
        href: "https://www.leclosdupetitsaintthomas.com/",
        external: true,
      },
    ],
    reverse: false,
    tinted: true,
  },
];

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantSchema) }}
      />
      <HomeHero />
      <BrandBand />
      <FeatureCards />
      {ROWS.map((row) => (
        <FeatureRow key={row.title} {...row} />
      ))}
      <ReservationFormSection />
    </>
  );
}
