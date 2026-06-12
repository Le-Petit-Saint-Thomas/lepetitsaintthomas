"use client";

// App Router cookie-consent mount. The legacy tree styles the banner via
// _cookieconsent.scss (not loaded here), so we pull the library's base CSS
// locally — scoped to App Router routes only. Reuses the existing consent
// configuration verbatim (GA4 wiring, categories) from the legacy component.
// NOTE (follow-up): port the terracotta brand theming for the app-route banner.
import "vanilla-cookieconsent/dist/cookieconsent.css";
import { CookieConsent } from "@/components/cookieConsent/cookieConsent";

export function CookieConsentMount() {
  return <CookieConsent />;
}
