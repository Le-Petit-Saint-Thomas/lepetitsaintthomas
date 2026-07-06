// schema.org JSON-LD builders. The Restaurant node is the primary entity for
// the site (a FoodEstablishment/LocalBusiness subtype); WebSite ties the domain
// to it, and BreadcrumbList powers breadcrumb rich results on inner pages.
import {
  SITE_URL,
  SITE_NAME,
  toAbsoluteUrl,
} from "@/config/site";

export const RESTAURANT_ID = `${SITE_URL}/#restaurant`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

const DESCRIPTIONS: Record<string, string> = {
  fr: "Restaurant gastronomique BIB Michelin et Maître Restaurateur à La Garnache, en Vendée. Cuisine 100% fait-maison, produits locaux et de saison, entre Noirmoutier et Nantes.",
  en: "Michelin Bib Gourmand and Maître Restaurateur fine-dining restaurant in La Garnache, Vendée. 100% homemade cooking from local, seasonal produce, between Noirmoutier and Nantes.",
};

/** Enriched Restaurant entity, used as the canonical business node site-wide. */
export function restaurantSchema(locale: string) {
  return {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    "@id": RESTAURANT_ID,
    name: SITE_NAME,
    description: DESCRIPTIONS[locale] ?? DESCRIPTIONS.fr,
    image: [
      toAbsoluteUrl("/photos/restaurant/banner.jpg"),
      toAbsoluteUrl("/photos/restaurant/gallery-1.jpg"),
      toAbsoluteUrl("/photos/restaurant/gallery-2.jpg"),
    ],
    logo: toAbsoluteUrl("/logos/logo-orange.svg"),
    url: SITE_URL,
    telephone: "+33251490599",
    email: "contact@lepetitsaintthomas.com",
    servesCuisine: ["Française", "Gastronomique"],
    priceRange: "€€€",
    currenciesAccepted: "EUR",
    paymentAccepted: "Cash, Credit Card",
    acceptsReservations: true,
    // Real distinctions (also stated in the prose description) — structuring
    // them reinforces the entity's credibility/E-E-A-T for Google.
    award: ["Michelin Bib Gourmand", "Maître Restaurateur"],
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
    hasMap:
      "https://www.google.com/maps/search/?api=1&query=46.8895223,-1.8336858",
    areaServed: [
      "La Garnache",
      "Challans",
      "Noirmoutier",
      "Nantes",
      "Vendée",
    ],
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
}

/** Site-level WebSite node, published by the restaurant entity. */
export function websiteSchema(locale: string) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: SITE_URL,
    name: SITE_NAME,
    inLanguage: locale === "en" ? "en-GB" : "fr-FR",
    publisher: { "@id": RESTAURANT_ID },
  };
}

/** BreadcrumbList from an ordered [{ name, url }] trail. */
export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}
