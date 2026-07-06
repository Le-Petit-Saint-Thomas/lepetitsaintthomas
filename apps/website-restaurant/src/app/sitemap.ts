import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { localizedUrl, hreflangUrls } from "@/config/seo";

// Public, indexable routes. Each entry is emitted for the default locale with
// per-locale <xhtml:link rel="alternate" hreflang> annotations so Google pairs
// the FR and EN versions. Keep in sync with src/app/[locale]/(site)/*.
const ROUTES: {
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
  priority: number;
}[] = [
  { path: "/", changeFrequency: "weekly", priority: 1.0 },
  { path: "/restaurant", changeFrequency: "monthly", priority: 0.9 },
  { path: "/menu", changeFrequency: "weekly", priority: 0.9 },
  { path: "/catering", changeFrequency: "monthly", priority: 0.9 },
  { path: "/booking", changeFrequency: "monthly", priority: 0.9 },
  { path: "/about", changeFrequency: "monthly", priority: 0.8 },
  { path: "/offer", changeFrequency: "monthly", priority: 0.7 },
  { path: "/takeaway", changeFrequency: "monthly", priority: 0.7 },
  // Accommodation is intentionally absent: it lives entirely on the external
  // leclosdupetitsaintthomas.com site (where the nav + home card point). The
  // restaurant site no longer carries its own /housing page or copy, so Google
  // surfaces the restaurant description rather than the sister-site's.
  { path: "/cgv", changeFrequency: "yearly", priority: 0.2 },
  { path: "/mentions-legales", changeFrequency: "yearly", priority: 0.2 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  // Stamp every entry at build time. Google leans on <lastmod>; priority and
  // changeFrequency are largely ignored. The build is the freshest signal we
  // have for these static marketing routes.
  const lastModified = new Date();
  return ROUTES.map(({ path, changeFrequency, priority }) => ({
    url: localizedUrl(routing.defaultLocale, path),
    lastModified,
    changeFrequency,
    priority,
    alternates: { languages: hreflangUrls(path) },
  }));
}
