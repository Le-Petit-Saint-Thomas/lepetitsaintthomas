import type { MetadataRoute } from "next";
import { SITE_URL } from "@/config/site";

// Generated robots.txt — keeps the host and sitemap URL in sync with SITE_URL
// across environments. The admin backoffice lives at
// admin.lepetitsaintthomas.com (apps/website-admin); /admin here is only a
// permanent redirect (see next.config.js), so nothing needs crawl-blocking.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
