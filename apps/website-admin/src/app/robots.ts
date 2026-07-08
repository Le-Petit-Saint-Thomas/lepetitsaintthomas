import type { MetadataRoute } from "next";

// The backoffice must never be crawled (every page is also noindex'd via the
// root layout metadata).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: "/",
    },
  };
}
