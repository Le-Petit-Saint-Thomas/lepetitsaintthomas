"use client";

// App Router cookie-consent mount. The legacy tree styles the banner via
// _cookieconsent.scss (not loaded here), so we pull the library's base CSS +
// the ported brand theme locally — scoped to App Router routes only. Reuses the
// existing consent configuration verbatim (GA4 wiring, categories).
import "vanilla-cookieconsent/dist/cookieconsent.css";
import "@/components/cookie-consent-theme.css";
import { CookieConsent } from "@/components/cookieConsent/cookieConsent";

export function CookieConsentMount() {
  return <CookieConsent />;
}
