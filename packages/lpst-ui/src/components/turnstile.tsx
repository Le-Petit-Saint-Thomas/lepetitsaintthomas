import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { ReactElement, Ref } from 'react';

// Cloudflare Turnstile for the public forms. The widget is in invisible
// mode (set on Cloudflare's side): it never shows anything, and Cloudflare
// checks the browser in the background. Without a configured Turnstile site key
// (passed via `siteKey`, runtime `window.__LPST_PUBLIC_CONFIG__`, or
// `PUBLIC_TURNSTILE_SITE_KEY`), there is no widget, no script and no token,
// and the forms behave as they did before.
interface LpstPublicRuntimeConfig {
  readonly apiUrl?: string;
  readonly gaId?: string;
  readonly turnstileSiteKey?: string;
}

declare global {
  var __LPST_PUBLIC_CONFIG__: LpstPublicRuntimeConfig | undefined;
  interface ImportMetaEnv {
    readonly PUBLIC_TURNSTILE_SITE_KEY?: string;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

const readBridgeSiteKey = (): string | undefined => {
  const fromBridge =
    globalThis.__LPST_PUBLIC_CONFIG__?.turnstileSiteKey?.trim();

  return fromBridge === undefined || fromBridge === '' ? undefined : fromBridge;
};

const readStaticSiteKey = (): string | undefined => {
  // Keep literal `import.meta.env.PUBLIC_TURNSTILE_SITE_KEY` so Vite/Astro inlines it.
  const fromVite = import.meta.env?.PUBLIC_TURNSTILE_SITE_KEY?.trim();

  if (fromVite !== undefined && fromVite.length > 0) {
    return fromVite;
  }

  const fromProcess =
    typeof process === 'undefined'
      ? undefined
      : process.env.PUBLIC_TURNSTILE_SITE_KEY?.trim();

  return fromProcess === undefined || fromProcess === ''
    ? undefined
    : fromProcess;
};

const STATIC_TURNSTILE_SITE_KEY: string | undefined = readStaticSiteKey();

/** The site key, or `undefined` when Turnstile is off. */
export const TURNSTILE_SITE_KEY: string | undefined =
  readBridgeSiteKey() ?? STATIC_TURNSTILE_SITE_KEY;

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

const subscribeSiteKey = (): (() => void) => () => {
  // `window.__LPST_PUBLIC_CONFIG__` is populated once by the SSR bootstrap script.
};

const getServerTurnstileSiteKey = (): string | undefined =>
  STATIC_TURNSTILE_SITE_KEY;

const getClientTurnstileSiteKey = (): string | undefined =>
  readBridgeSiteKey() ?? STATIC_TURNSTILE_SITE_KEY;

/** A form's Turnstile: its widget, its current token and its reset. */
export const useTurnstile = ({
  className,
  siteKey,
}: {
  readonly className?: string;
  readonly siteKey?: string;
} = {}): Turnstile => {
  const [token, setToken] = useState<string | undefined>(undefined);
  const handle = useRef<TurnstileHandle>(null);
  // Uses `useSyncExternalStore` with an explicit server snapshot so SSR and
  // initial client hydration match even when `PUBLIC_TURNSTILE_SITE_KEY` is
  // supplied at runtime via Cloudflare Worker bindings (`__LPST_PUBLIC_CONFIG__`).
  const configuredSiteKey = useSyncExternalStore(
    subscribeSiteKey,
    getClientTurnstileSiteKey,
    getServerTurnstileSiteKey
  );

  const reset = useCallback(() => {
    setToken(undefined);
    handle.current?.reset();
  }, []);

  const activeSiteKey = siteKey?.trim() || configuredSiteKey;

  return {
    reset,
    token,
    widget:
      activeSiteKey === undefined || activeSiteKey === '' ? null : (
        <TurnstileWidget
          ref={handle}
          className={className}
          onToken={setToken}
          siteKey={activeSiteKey}
        />
      ),
  };
};
