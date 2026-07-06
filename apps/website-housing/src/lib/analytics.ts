/**
 * Google Analytics 4 (gtag.js) — loaded ONLY after the visitor grants the
 * `analytics` cookie category (see CookieConsent.tsx). Until then nothing is
 * requested from Google: the consent-default snippet in the locale layout sets
 * every storage signal to "denied" (Google Consent Mode v2) before gtag could
 * ever run, and we don't inject the gtag script at all until consent lands.
 * This keeps the analytics toggle in the banner meaningful and CNIL-friendly.
 *
 * The measurement id is inlined from NEXT_PUBLIC_GA_ID at build time (baked via
 * the Dockerfile ARG for production, like NEXT_PUBLIC_API_URL). When the var is
 * absent every function here is a no-op, so local `npm run dev` stays clean.
 */
import { reportWebVitalsToGA4 } from "@/lib/webVitals";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __gaLoaded?: boolean;
  }
}

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

function updateConsent(analyticsStorage: "granted" | "denied") {
  window.gtag?.("consent", "update", { analytics_storage: analyticsStorage });
}

/** Grant analytics consent and lazy-load the GA4 gtag script (once). */
export function enableAnalytics() {
  if (!GA_ID) return;
  updateConsent("granted");
  loadGtag();
  // Report Core Web Vitals (with attribution) to GA4 — the only field-CWV
  // source for this low-traffic site (no CrUX data).
  reportWebVitalsToGA4();
}

/** Revoke analytics consent: tell Consent Mode to stop, then drop GA cookies. */
export function disableAnalytics() {
  if (!GA_ID) return;
  updateConsent("denied");
  clearGaCookies();
}

function loadGtag() {
  if (!GA_ID || window.__gaLoaded) return;
  window.__gaLoaded = true;
  window.dataLayer = window.dataLayer || [];
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(script);
  // gtag() and the Consent Mode v2 defaults are already defined by the
  // beforeInteractive snippet in the locale layout.
  window.gtag?.("js", new Date());
  window.gtag?.("config", GA_ID);
}

function clearGaCookies() {
  const host = window.location.hostname;
  const baseDomain = host.replace(/^www\./, "");
  document.cookie.split("; ").forEach((entry) => {
    const name = entry.split("=")[0];
    if (!/^(_ga|_gid$|_gat)/.test(name)) return;
    // Cover the cookie whether it was scoped to the host or the registrable domain.
    for (const domain of ["", `; domain=${host}`, `; domain=.${baseDomain}`]) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  });
}
