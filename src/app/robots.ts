import type { MetadataRoute } from "next";
import { SITE_URL } from "@/config/site";

// Generated robots.txt — keeps the host and sitemap URL in sync with SITE_URL
// across environments. Admin is crawl-blocked (and noindex'd in its layout).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/admin/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
