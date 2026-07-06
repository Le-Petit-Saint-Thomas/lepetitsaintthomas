import type { MetadataRoute } from "next";
import {
  SITE_NAME,
  DEFAULT_DESCRIPTION,
} from "@/config/site";

// Web app manifest (served at /manifest.webmanifest, linked from the root
// layout). Uses the existing favicon + brand logo so no new raster assets are
// needed; SVG icons cover any size on modern browsers.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: "Petit St Thomas",
    description: DEFAULT_DESCRIPTION,
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#c25e1c",
    lang: "fr",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "48x48",
        type: "image/x-icon",
      },
      {
        src: "/logos/logo-orange.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
