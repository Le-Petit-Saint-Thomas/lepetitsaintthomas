import type { Locale } from "@/i18n/routing";
import { getContent } from "@/content";

// Schema.org JSON-LD builders for Le Clos du Petit Saint Thomas (a 4★ gîte).
// The original site had no structured data at all — this adds LodgingBusiness,
// per-housing Accommodation, and FAQPage markup for rich results + AI search.

const BASE = "https://leclosdupetitsaintthomas.com";

// La Garnache town centre (approximate). TODO(content): confirm exact coordinates with owner.
const GEO = { latitude: 46.8917, longitude: -1.8233 };

const POSTAL_ADDRESS = {
  "@type": "PostalAddress",
  streetAddress: "Centre bourg",
  addressLocality: "La Garnache",
  postalCode: "85710",
  addressRegion: "Vendée",
  addressCountry: "FR",
} as const;

const AMENITIES = ["Sauna", "WiFi", "Free parking", "Terrace", "Fully equipped kitchen"];

function localeUrl(locale: Locale, path = "") {
  const prefix = locale === "fr" ? "" : `/${locale}`;
  return `${BASE}${prefix}${path}`;
}

// Structured per-housing facts (the descriptions are prose; these are the machine-readable numbers).
const HOUSING_FACTS: Record<
  string,
  { occupancy: number; bedrooms: number; bathrooms: number }
> = {
  "la-villa-arty": { occupancy: 12, bedrooms: 4, bathrooms: 5 },
  "l-atelier-d-artistes": { occupancy: 6, bedrooms: 2, bathrooms: 2 },
  "le-clos-du-petit-saint-thomas": { occupancy: 18, bedrooms: 6, bathrooms: 7 },
};

/** Site-wide LodgingBusiness (rendered on every page via the locale layout). */
export function siteLodgingJsonLd(locale: Locale, description: string) {
  const c = getContent(locale);
  return {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    "@id": `${BASE}/#lodging`,
    name: "Le Clos du Petit Saint Thomas",
    description,
    url: localeUrl(locale),
    telephone: c.contact.phoneHref.replace("tel:", ""),
    email: c.contact.email.toLowerCase(),
    image: `${BASE}/photos/home/banner.jpg`,
    address: POSTAL_ADDRESS,
    geo: { "@type": "GeoCoordinates", ...GEO },
    starRating: { "@type": "Rating", ratingValue: "4", bestRating: "5" },
    priceRange: "€€€",
    petsAllowed: false,
    checkinTime: "15:00",
    checkoutTime: "10:00",
    numberOfRooms: 6,
    sameAs: c.socialLinks.filter((l) => l.external).map((l) => l.href),
    amenityFeature: AMENITIES.map((name) => ({
      "@type": "LocationFeatureSpecification",
      name,
      value: true,
    })),
  };
}

/** Per-housing Accommodation/LodgingBusiness for the /hebergements/[slug] pages. */
export function housingJsonLd(locale: Locale, slug: string) {
  const c = getContent(locale);
  const h = c.housingDetails[slug];
  if (!h) return null;
  const facts = HOUSING_FACTS[slug];
  return {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    "@id": `${BASE}/hebergements/${slug}#lodging`,
    name: h.name,
    description: h.description,
    url: localeUrl(locale, `/hebergements/${slug}`),
    image: `${BASE}${h.mainImage}`,
    address: POSTAL_ADDRESS,
    geo: { "@type": "GeoCoordinates", ...GEO },
    starRating: { "@type": "Rating", ratingValue: "4", bestRating: "5" },
    telephone: c.contact.phoneHref.replace("tel:", ""),
    ...(facts
      ? {
          numberOfRooms: facts.bedrooms,
          numberOfBathroomsTotal: facts.bathrooms,
          petsAllowed: false,
          containsPlace: {
            "@type": "Accommodation",
            occupancy: {
              "@type": "QuantitativeValue",
              maxValue: facts.occupancy,
              unitText: "person",
            },
            numberOfBedrooms: facts.bedrooms,
          },
        }
      : {}),
    amenityFeature: AMENITIES.map((name) => ({
      "@type": "LocationFeatureSpecification",
      name,
      value: true,
    })),
  };
}

/** WebSite entity, linked to the LodgingBusiness as publisher. */
export function websiteJsonLd(locale: Locale) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${BASE}/#website`,
    name: "Le Clos du Petit Saint Thomas",
    url: localeUrl(locale),
    inLanguage: locale === "fr" ? "fr-FR" : "en-GB",
    publisher: { "@id": `${BASE}/#lodging` },
  };
}

/** FAQPage markup from the localized FAQ list. */
export function faqJsonLd(locale: Locale) {
  const c = getContent(locale);
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: c.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
