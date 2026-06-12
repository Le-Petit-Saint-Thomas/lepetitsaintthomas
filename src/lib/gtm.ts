/**
 * Google Tag Manager — loaded ONLY after the visitor grants the `analytics`
 * cookie category (see CookieConsent.tsx). Until then nothing is requested from
 * Google: the consent-default snippet in the locale layout sets every storage
 * signal to "denied" (Google Consent Mode v2) before GTM could ever run, and we
 * don't inject the container script at all until consent lands. This keeps the
 * analytics toggle in the banner meaningful and the site CNIL-friendly.
 *
 * The container id is inlined from NEXT_PUBLIC_GTM_ID at build time (baked via
 * the Dockerfile ARG for production, like NEXT_PUBLIC_API_URL). When the var is
 * absent every function here is a no-op, so local `npm run dev` stays clean.
 */
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __gtmLoaded?: boolean;
  }
}

export const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID;

function updateConsent(analyticsStorage: "granted" | "denied") {
  window.gtag?.("consent", "update", { analytics_storage: analyticsStorage });
}

/** Grant analytics consent and lazy-load the GTM container (once). */
export function enableAnalytics() {
  if (!GTM_ID) return;
  updateConsent("granted");
  loadGtm();
}

/** Revoke analytics consent: tell Consent Mode to stop, then drop GA cookies. */
export function disableAnalytics() {
  if (!GTM_ID) return;
  updateConsent("denied");
  clearGaCookies();
}

function loadGtm() {
  if (!GTM_ID || window.__gtmLoaded) return;
  window.__gtmLoaded = true;
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(script);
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
