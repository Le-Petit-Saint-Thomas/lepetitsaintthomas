import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { getContent } from "@/content";

const BASE = "https://leclosdupetitsaintthomas.com";

const STATIC_PATHS = [
  "",
  "/about",
  "/services",
  "/alentours",
  "/gallery",
  "/privatisation",
  "/contact",
  "/book",
  "/privacy-policy",
  "/terms-conditions",
  "/contrat",
];

function href(locale: string, path: string) {
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  return `${BASE}${prefix}${path}`;
}

export default function sitemap(): MetadataRoute.Sitemap {
  const housingPaths = Object.keys(getContent(routing.defaultLocale).housingDetails).map(
    (slug) => `/hebergements/${slug}`,
  );
  const paths = [...STATIC_PATHS, ...housingPaths];

  return paths.map((path) => ({
    url: href(routing.defaultLocale, path),
    changeFrequency: "monthly",
    priority: path === "" ? 1 : 0.7,
    alternates: {
      languages: {
        ...Object.fromEntries(routing.locales.map((l) => [l, href(l, path)])),
        "x-default": href(routing.defaultLocale, path),
      },
    },
  }));
}
