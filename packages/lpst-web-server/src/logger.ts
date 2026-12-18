import { Effect, Logger } from 'effect';
import type { Layer } from 'effect';

/**
 * Structured JSON logger layer for Cloudflare Workers: emits one JSON line per
 * log event with timestamp, level, message, annotations, and spans so
 * Cloudflare Workers Logs / Tail index fields cleanly.
 */
export const StructuredLoggerLive: Layer.Layer<never> = Logger.layer([
  Logger.consoleJson,
]);

/** Annotates an Effect with structured HTTP request metadata and logs completion. */
export const withRequestLogging = <A, E, R>(
  app: string,
  request: Request,
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, E, R> => {
  const url = new URL(request.url);

  return Effect.annotateLogs(Effect.withLogSpan(effect, 'http.request'), {
    app,
    method: request.method,
    path: url.pathname,
  });
};
