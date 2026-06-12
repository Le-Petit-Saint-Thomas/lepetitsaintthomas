import { setRequestLocale, getTranslations } from "next-intl/server";
import { HomeHero } from "@/components/home/HomeHero";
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

export default async function HomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("home");
  const tc = await getTranslations("common");

  const ROWS: FeatureRowProps[] = [
    {
      title: t("rows.restaurant.title"),
      image: {
        src: "/photos/home/david-magali.jpg",
        alt: t("rows.restaurant.alt"),
        width: 496,
        height: 467,
      },
      paragraphs: [t("rows.restaurant.p1"), t("rows.restaurant.p2")],
      ctas: [
        { label: tc("learnMore"), href: "/about" },
        {
          label: t("rows.restaurant.book"),
          href: "/booking?type=restaurant",
          primary: true,
        },
      ],
      reverse: false,
      tinted: true,
    },
    {
      title: t("rows.catering.title"),
      image: {
        src: "/photos/home/catering.jpg",
        alt: t("rows.catering.alt"),
        width: 491,
        height: 466,
      },
      paragraphs: [t("rows.catering.p1")],
      ctas: [{ label: tc("learnMore"), href: "/catering" }],
      reverse: true,
      tinted: false,
    },
    {
      title: t("rows.housing.title"),
      image: {
        src: "/photos/home/housing-entree.jpg",
        alt: t("rows.housing.alt"),
        width: 1000,
        height: 1000,
      },
      paragraphs: [t("rows.housing.p1")],
      ctas: [
        {
          label: tc("learnMore"),
          href: "https://www.leclosdupetitsaintthomas.com/",
          external: true,
        },
      ],
      reverse: false,
      tinted: true,
    },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurantSchema) }}
      />
      <HomeHero />
      <FeatureCards />
      {ROWS.map((row) => (
        <FeatureRow key={row.title} {...row} />
      ))}
      <ReservationFormSection />
    </>
  );
}
