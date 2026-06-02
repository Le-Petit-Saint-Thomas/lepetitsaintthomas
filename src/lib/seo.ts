// Per-page canonical + hreflang alternates for Next's Metadata API.
// fr is the default locale (served at /), en is prefixed (/en). Emits a self
// canonical per locale plus fr/en/x-default language alternates.
const BASE = "https://leclosdupetitsaintthomas.com";

export function localeAlternates(locale: string, path: string) {
  const clean = path === "/" ? "" : path;
  const fr = `${BASE}${clean}`;
  const en = `${BASE}/en${clean}`;
  return {
    canonical: locale === "fr" ? fr : en,
    languages: { fr, en, "x-default": fr },
  };
}
