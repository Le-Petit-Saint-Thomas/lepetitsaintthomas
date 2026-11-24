// Core Web Vitals → GA4 reporter (with attribution). Housing has no CrUX field
// data (low traffic), so this is the only way to get real field CWV. Called
// only from the analytics-consent path (see lib/analytics.ts), after gtag is
// loaded, so it never runs without consent; web-vitals is dynamically imported
// to stay out of the main bundle.
import type { Metric } from 'web-vitals';

const send = (metric: Metric, target: string | undefined) => {
  const { gtag } = window;

  if (!gtag) {
    return;
  }

  gtag('event', metric.name, {
    // Element responsible for the metric (CSS selector). Register an
    // event-scoped GA4 custom dimension on 'debug_target' to read it in reports.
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

/** Start reporting CWV (CLS/LCP/INP) with attribution to GA4. */
export const reportWebVitalsToGA4 = () => {
  void loadMetrics();
};
