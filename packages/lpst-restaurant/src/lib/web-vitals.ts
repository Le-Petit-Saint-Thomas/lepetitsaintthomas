// Core Web Vitals → GA4 reporter (with attribution). The field CLS for the site
// is poor (~0.68 on mobile) but isn't lab-reproducible, so we capture the
// largest-shift element from real sessions and send it to GA4. Called ONLY from
// the analytics cookie-consent accept path (see cookieConsent.tsx), so it never
// runs without consent, and web-vitals is dynamically imported so it stays out
// of the main bundle.
import type { Metric } from 'web-vitals';

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    gtag?: Gtag;
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

const send = (metric: Metric, target: string | undefined) => {
  const { gtag } = window;

  if (!gtag) {
    return;
  }

  gtag('event', metric.name, {
    // The element responsible for the metric (CSS selector). To read this back
    // in GA4 reports/Data API, register an event-scoped custom dimension on the
    // 'debug_target' parameter (Admin → Custom definitions).
    debug_target: target ?? '(not-set)',
    metric_id: metric.id,
    metric_rating: metric.rating,
    // GA4 event metrics are integers; CLS is a tiny unitless number, so scale
    // it ×1000 (the web.dev convention). LCP/INP are already in ms.
    metric_value: Math.round(
      metric.name === 'CLS' ? metric.delta * 1000 : metric.delta
    ),
    non_interaction: true,
  });
};

const loadMetrics = async () => {
  try {
    const { onCLS, onLCP, onINP } = await import('web-vitals/attribution');
    onCLS((m) => send(m, m.attribution.largestShiftTarget));
    onLCP((m) => send(m, m.attribution.target));
    onINP((m) => send(m, m.attribution.interactionTarget));
  } catch {
    // Telemetry load/runtime failures must leave page behavior intact.
  }
};

let started = false;

/** Start reporting CWV (CLS/LCP/INP) with attribution to GA4. Idempotent-safe. */
export const reportWebVitalsToGA4 = () => {
  if (started) {
    return;
  }

  started = true;
  void loadMetrics();
};
