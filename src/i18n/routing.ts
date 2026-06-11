import { defineRouting } from "next-intl/routing";

export const routing = defineRouting({
  locales: ["fr", "en"],
  defaultLocale: "fr",
  // French (default) lives at "/", English at "/en".
  localePrefix: "as-needed",
});

export type Locale = (typeof routing.locales)[number];
