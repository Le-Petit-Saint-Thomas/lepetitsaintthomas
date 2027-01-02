import { useEffect, useState } from 'react';

import { advancePollAttempt } from './poll-attempt';

/** Alliance-Réseaux / OpenPro product references — one per housing. */
export type OpenProUi = 'OSMB-131925-1' | 'OSMB-131925-2' | 'OSMB-131925-3';

export interface OpenProEmbedLabels {
  readonly errorBody: string;
  readonly errorTitle: string;
  readonly loading: string;
}

const DEFAULT_LABELS: OpenProEmbedLabels = {
  errorBody:
    'Contactez-nous directement par téléphone ou par e-mail pour vérifier les disponibilités.',
  errorTitle: 'Le calendrier de réservation est momentanément indisponible.',
  loading: 'Chargement des disponibilités…',
};

interface OpenProWidget {
  PreApp: (key: string, value: string) => void;
  Initialise: () => void;
}

interface AllianceReseauxApi {
  Widget: {
    Instance: (
      kind: 'Produit',
      opts: {
        idIntegration: number;
        idPanier: string;
        langue: string;
        ui: OpenProUi;
      }
    ) => OpenProWidget;
  };
}

/** Le Clos's OpenPro account constants (cart id + integration id). */
const COMMON_OPTS = { idIntegration: 316, idPanier: 'MQUxMTE' } as const;
const POLL_MS = 250;
const RELOAD_GUARD_KEY = 'lpst:openpro-reload';
const RELOAD_GUARD_WINDOW_MS = 3000;

declare global {
  interface Window {
    AllianceReseaux?: unknown;
    __lpstOpenProLangue?: string;
    __lpstOpenProStale?: boolean;
  }
}

const isStaleOpenProSingleton = (langue: string): boolean =>
  window.__lpstOpenProStale === true ||
  (window.__lpstOpenProLangue !== undefined &&
    window.__lpstOpenProLangue !== langue);

const clearReloadGuard = (): void => {
  try {
    window.sessionStorage?.removeItem(RELOAD_GUARD_KEY);
  } catch {
    // Storage may be unavailable in restricted contexts.
  }
};

const tryReloadForFreshOpenPro = (): boolean => {
  const { location } = window;

  if (!location) {
    return false;
  }

  const currentHref = location.href ?? '';
  const now = Date.now();

  try {
    const raw = window.sessionStorage?.getItem(RELOAD_GUARD_KEY);

    if (raw) {
      const separator = raw.indexOf(':');
      const lastTs = Number(separator === -1 ? '' : raw.slice(0, separator));
      const lastHref = separator === -1 ? '' : raw.slice(separator + 1);

      if (
        lastHref === currentHref &&
        Number.isFinite(lastTs) &&
        now - lastTs < RELOAD_GUARD_WINDOW_MS
      ) {
        return false;
      }
    }

    window.sessionStorage?.setItem(
      RELOAD_GUARD_KEY,
      `${String(now)}:${currentHref}`
    );
  } catch {
    // Storage may be unavailable in restricted contexts.
  }

  location.reload();

  return true;
};

const isReadyApi = (api: unknown): api is AllianceReseauxApi => {
  if (!api || typeof api !== 'object' || !('Widget' in api)) {
    return false;
  }

  const widget = api.Widget;

  return (
    !!widget &&
    typeof widget === 'object' &&
    'Instance' in widget &&
    typeof widget.Instance === 'function'
  );
};

const getReadyApi = (): AllianceReseauxApi | undefined => {
  const api = window.AllianceReseaux;

  return isReadyApi(api) ? api : undefined;
};

type Status = 'loading' | 'ready' | 'error';

const LoadingNote = ({ text }: { readonly text: string }) => (
  <output
    aria-live="polite"
    className="text-ink/65 block py-[40px] text-center font-sans text-[13px] tracking-[-0.02em]"
  >
    {text}
  </output>
);

const BookingFallback = ({
  title,
  body,
}: {
  readonly title: string;
  readonly body: string;
}) => (
  <div
    role="alert"
    className="border-ink/15 flex flex-col gap-[12px] border px-[24px] py-[28px]"
  >
    <p className="text-ink font-serif text-[20px] leading-[1.1] md:text-[24px]">
      {title}
    </p>
    <p className="text-ink/65 font-sans text-[13px] leading-[1.5]">{body}</p>
    <div className="flex flex-col gap-[4px] pt-[4px]">
      <a
        href="tel:+33251490599"
        className="text-ink focus-visible:outline-ink w-fit font-sans text-[15px] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        02 51 49 05 99
      </a>
      <a
        href="mailto:contact@leclosdupetitsaintthomas.com"
        className="text-ink/75 focus-visible:outline-ink w-fit font-sans text-[13px] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        contact@leclosdupetitsaintthomas.com
      </a>
    </div>
  </div>
);

export const OpenProEmbed = ({
  ui,
  langue = 'fr',
  scriptFailed = false,
  labels = DEFAULT_LABELS,
}: {
  readonly ui: OpenProUi;
  readonly langue?: string;
  readonly scriptFailed?: boolean;
  readonly labels?: OpenProEmbedLabels;
}) => {
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    if (scriptFailed) {
      return;
    }

    // OpenPro keeps mutable singleton state (OsPanier, cached overlay nodes,
    // oslangue-*) on window that breaks if Astro View Transitions swapped away
    // from /book and returned or changed locale (/book <-> /en/book). Reload
    // once for a clean document before initializing the widget.
    if (isStaleOpenProSingleton(langue)) {
      if (tryReloadForFreshOpenPro()) {
        return;
      }
    } else {
      clearReloadGuard();
    }

    let cancelled = false;
    let attempts = 0;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    const tick = (): boolean => {
      if (cancelled) {
        return true;
      }

      const el = document.querySelector<HTMLElement>(`#widget-produit-${ui}`);

      if (!el) {
        return false;
      }

      if (el.childNodes.length > 0) {
        setStatus('ready');

        return true;
      }

      if (el.dataset.initialized !== 'true') {
        const api = getReadyApi();

        if (!api) {
          const nextAttempt = advancePollAttempt(attempts);
          ({ attempts } = nextAttempt);

          if (nextAttempt.reachedLimit) {
            setStatus('error');

            return true;
          }

          return false;
        }

        const widget = api.Widget.Instance('Produit', {
          ...COMMON_OPTS,
          langue,
          ui,
        });

        widget.PreApp('panier.target', '_blank');
        widget.Initialise();
        el.dataset.initialized = 'true';
        window.__lpstOpenProLangue = langue;

        return false;
      }

      const nextAttempt = advancePollAttempt(attempts);
      ({ attempts } = nextAttempt);

      if (nextAttempt.reachedLimit) {
        setStatus('error');

        return true;
      }

      return false;
    };

    queueMicrotask(() => {
      if (cancelled) {
        return;
      }

      setStatus('loading');

      if (!tick()) {
        intervalId = setInterval(() => {
          if (tick() && intervalId !== undefined) {
            clearInterval(intervalId);
          }
        }, POLL_MS);
      }
    });

    return () => {
      cancelled = true;

      if (intervalId !== undefined) {
        clearInterval(intervalId);
      }
    };
  }, [ui, langue, scriptFailed]);

  useEffect(
    () => () => {
      for (const node of document.querySelectorAll(
        '.OsPanierPopIn.os-overlay, .os-overlay-mask'
      )) {
        node.remove();
      }
    },
    []
  );

  const displayStatus = scriptFailed ? 'error' : status;

  return (
    <div className="lcst-booking-panel" data-openpro-lang={langue}>
      <div id={`widget-produit-${ui}`} hidden={displayStatus === 'error'} />
      {displayStatus === 'loading' ? (
        <LoadingNote text={labels.loading} />
      ) : null}
      {displayStatus === 'error' ? (
        <BookingFallback title={labels.errorTitle} body={labels.errorBody} />
      ) : null}
    </div>
  );
};
