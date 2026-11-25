'use client';

import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import type { ReactElement, Ref } from 'react';

// Cloudflare Turnstile for the public forms. The widget is in managed mode
// (set on Cloudflare's side) and only appears when Cloudflare wants the
// visitor to do something; otherwise it is invisible. Without
// NEXT_PUBLIC_TURNSTILE_SITE_KEY there is no widget, no script and no token,
// and the forms behave as they did before.
//
// The variable is read by its full name so Next inlines it at build time.
const configured = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();

/** The site key, or `undefined` when Turnstile is off. */
export const TURNSTILE_SITE_KEY =
  configured === undefined || configured === '' ? undefined : configured;

const SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface RenderOptions {
  readonly appearance: 'always' | 'execute' | 'interaction-only';
  readonly callback: (token: string) => void;
  readonly 'error-callback': () => void;
  readonly 'expired-callback': () => void;
  readonly sitekey: string;
}

interface TurnstileApi {
  readonly remove: (widgetId: string) => void;
  readonly render: (
    container: HTMLElement,
    options: RenderOptions
  ) => string | null | undefined;
  readonly reset: (widgetId: string) => void;
}

const api = (): TurnstileApi | undefined =>
  // SAFETY: Cloudflare's script defines `window.turnstile` with this API;
  // until it has run, the property is absent and this reads `undefined`.
  (window as Window & { turnstile?: TurnstileApi }).turnstile;

// The widgets waiting for the script, and the script once it is added.
const waiting = new Set<(turnstile: TurnstileApi) => void>();
let script: HTMLScriptElement | undefined;

/**
 * Calls `ready` once Cloudflare's script has run, adding the script on first
 * use (one for every widget on the page). The answer stops the wait. When
 * the script cannot load (a blocker, no network), `ready` is never called:
 * the form is sent without a token, and the API decides.
 */
const whenLoaded = (ready: (turnstile: TurnstileApi) => void): (() => void) => {
  const loaded = api();

  if (loaded !== undefined) {
    ready(loaded);

    return () => {
      // Nothing is waiting.
    };
  }

  waiting.add(ready);

  if (script === undefined) {
    const added = document.createElement('script');

    added.src = SCRIPT_URL;
    added.async = true;
    added.addEventListener('load', () => {
      const started = api();

      if (started !== undefined) {
        for (const waiter of waiting) {
          waiter(started);
        }
      }

      waiting.clear();
    });
    added.addEventListener('error', () => {
      // The next form to mount tries again.
      added.remove();
      script = undefined;
      waiting.clear();
    });
    document.head.append(added);
    script = added;
  }

  return () => {
    waiting.delete(ready);
  };
};

export interface TurnstileHandle {
  /** A fresh challenge: a token is good for one submission only. */
  readonly reset: () => void;
}

export interface TurnstileWidgetProps {
  readonly className?: string | undefined;
  /** The current token, or `undefined` once it has expired or failed. */
  readonly onToken: (token: string | undefined) => void;
  readonly ref?: Ref<TurnstileHandle>;
  readonly siteKey: string;
}

/** One Turnstile widget, rendered where it is placed in the form. */
export const TurnstileWidget = ({
  className,
  onToken,
  ref,
  siteKey,
}: TurnstileWidgetProps) => {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  const report = useRef(onToken);

  useEffect(() => {
    report.current = onToken;
  }, [onToken]);

  useImperativeHandle(
    ref,
    () => ({
      reset: () => {
        report.current(undefined);

        const turnstile = api();

        if (turnstile !== undefined && widgetId.current !== undefined) {
          turnstile.reset(widgetId.current);
        }
      },
    }),
    []
  );

  useEffect(() => {
    const stopWaiting = whenLoaded((turnstile) => {
      if (container.current === null) {
        return;
      }

      widgetId.current =
        turnstile.render(container.current, {
          appearance: 'interaction-only',
          callback: (token) => {
            report.current(token);
          },
          'error-callback': () => {
            report.current(undefined);
          },
          'expired-callback': () => {
            report.current(undefined);
          },
          sitekey: siteKey,
        }) ?? undefined;
    });

    return () => {
      stopWaiting();

      const turnstile = api();

      if (turnstile !== undefined && widgetId.current !== undefined) {
        turnstile.remove(widgetId.current);
      }

      widgetId.current = undefined;
    };
  }, [siteKey]);

  return <div ref={container} className={className} />;
};

export interface Turnstile {
  /** Starts a new challenge; call it after every submission. */
  readonly reset: () => void;
  /** What to send as `turnstileToken`; `undefined` is left out of the JSON. */
  readonly token: string | undefined;
  /** The widget to place in the form, or `null` when Turnstile is off. */
  readonly widget: ReactElement | null;
}

/** A form's Turnstile: its widget, its current token and its reset. */
export const useTurnstile = ({
  className,
}: { readonly className?: string } = {}): Turnstile => {
  const [token, setToken] = useState<string | undefined>(undefined);
  const handle = useRef<TurnstileHandle>(null);

  const reset = useCallback(() => {
    setToken(undefined);
    handle.current?.reset();
  }, []);

  return {
    reset,
    token,
    widget:
      TURNSTILE_SITE_KEY === undefined ? null : (
        <TurnstileWidget
          ref={handle}
          className={className}
          onToken={setToken}
          siteKey={TURNSTILE_SITE_KEY}
        />
      ),
  };
};
