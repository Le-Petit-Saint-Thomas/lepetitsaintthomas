/**
 * Google Analytics 4 (gtag.js) — loaded ONLY after the visitor grants the
 * `analytics` cookie category (see cookie-consent.tsx). Until then nothing is
 * requested from Google: the consent-default snippet in BaseLayout sets
 * every storage signal to "denied" (Google Consent Mode v2) before gtag could
 * ever run, and we don't inject the gtag script at all until consent lands.
 */
import { eraseCookies } from 'vanilla-cookieconsent';

import { reportWebVitalsToGA4 } from '@/lib/web-vitals';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    __gaLoaded?: boolean;
    __LPST_PUBLIC_CONFIG__?: {
      readonly apiUrl?: string;
      readonly gaId?: string;
      readonly turnstileSiteKey?: string;
    };
  }
}

const resolveGaId = (): string | undefined => {
  if (typeof window !== 'undefined') {
    const fromBridge = window.__LPST_PUBLIC_CONFIG__?.gaId?.trim();

    if (fromBridge) {
      return fromBridge;
    }
  }

  const fromVite = import.meta.env?.PUBLIC_GA_ID?.trim();

  return fromVite || undefined;
};

export const GA_ID = resolveGaId();

let analyticsGranted = false;

const updateConsent = (analyticsStorage: 'granted' | 'denied') => {
  window.gtag?.('consent', 'update', { analytics_storage: analyticsStorage });
};

const loadGtag = (measurementId: string) => {
  if (window.__gaLoaded) {
    return;
  }

  window.__gaLoaded = true;
  window.dataLayer ||= [];
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
  document.head.append(script);
  window.gtag?.('js', new Date());
  window.gtag?.('config', measurementId);
};

/** Grant analytics consent and lazy-load the GA4 gtag script (once). */
export const enableAnalytics = () => {
  const measurementId = resolveGaId();

  if (!measurementId) {
    return;
  }

  analyticsGranted = true;
  updateConsent('granted');
  loadGtag(measurementId);
  reportWebVitalsToGA4();
};

/** Record a soft-navigation page view during Astro View Transitions when consented. */
export const trackPageView = () => {
  if (!analyticsGranted || !window.__gaLoaded) {
    return;
  }

  window.gtag?.('event', 'page_view', {
    page_location: window.location.href,
    page_path: `${window.location.pathname}${window.location.search}`,
    page_title: document.title,
  });
};

const clearGaCookies = () => {
  const host = window.location.hostname;
  const baseDomain = host.replace(/^www\./u, '');
  const cookies = /^(?:_ga|_gid$|_gat)/u;

  for (const domain of ['', host, `.${baseDomain}`]) {
    eraseCookies(cookies, '/', domain);
  }
};

/** Revoke analytics consent: tell Consent Mode to stop, then drop GA cookies. */
export const disableAnalytics = () => {
  analyticsGranted = false;
  const measurementId = resolveGaId();

  if (!measurementId) {
    return;
  }

  updateConsent('denied');
  clearGaCookies();
};
