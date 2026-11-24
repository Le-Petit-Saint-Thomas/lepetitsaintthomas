/**
 * Google Analytics 4 (gtag.js) — loaded ONLY after the visitor grants the
 * `analytics` cookie category (see cookie-consent.tsx). Until then nothing is
 * requested from Google: the consent-default snippet in the locale layout sets
 * every storage signal to "denied" (Google Consent Mode v2) before gtag could
 * ever run, and we don't inject the gtag script at all until consent lands.
 * This keeps the analytics toggle in the banner meaningful and CNIL-friendly.
 *
 * The measurement id is inlined from NEXT_PUBLIC_GA_ID at build time (baked via
 * the Dockerfile ARG for production, like NEXT_PUBLIC_API_URL). When the var is
 * absent every function here is a no-op, so local `npm run dev` stays clean.
 */
import { eraseCookies } from 'vanilla-cookieconsent';

import { reportWebVitalsToGA4 } from '@/lib/web-vitals';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __gaLoaded?: boolean;
  }
}

export const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

const updateConsent = (analyticsStorage: 'granted' | 'denied') => {
  window.gtag?.('consent', 'update', { analytics_storage: analyticsStorage });
};

const loadGtag = () => {
  if (!GA_ID || window.__gaLoaded) {
    return;
  }

  window.__gaLoaded = true;
  window.dataLayer ||= [];
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.append(script);
  // gtag() and the Consent Mode v2 defaults are already defined by the
  // beforeInteractive snippet in the locale layout.
  window.gtag?.('js', new Date());
  window.gtag?.('config', GA_ID);
};

/** Grant analytics consent and lazy-load the GA4 gtag script (once). */
export const enableAnalytics = () => {
  if (!GA_ID) {
    return;
  }

  updateConsent('granted');
  loadGtag();
  // Report Core Web Vitals (with attribution) to GA4 — the only field-CWV
  // source for this low-traffic site (no CrUX data).
  reportWebVitalsToGA4();
};

const clearGaCookies = () => {
  const host = window.location.hostname;
  const baseDomain = host.replace(/^www\./u, '');
  const cookies = /^(?:_ga|_gid$|_gat)/u;

  // Match each original host/domain scope, using the consent library's cookie API.
  for (const domain of ['', host, `.${baseDomain}`]) {
    eraseCookies(cookies, '/', domain);
  }
};

/** Revoke analytics consent: tell Consent Mode to stop, then drop GA cookies. */
export const disableAnalytics = () => {
  if (!GA_ID) {
    return;
  }

  updateConsent('denied');
  clearGaCookies();
};
