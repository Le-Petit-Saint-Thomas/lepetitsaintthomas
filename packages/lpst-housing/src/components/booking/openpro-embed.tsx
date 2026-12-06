'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { advancePollAttempt } from './poll-attempt';

/** Alliance-Réseaux / OpenPro product references — one per housing. */
export type OpenProUi = 'OSMB-131925-1' | 'OSMB-131925-2' | 'OSMB-131925-3';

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

/** Returns the vendor API only once it's fully ready (Widget.Instance defined). */
declare global {
  interface Window {
    AllianceReseaux?: unknown;
  }
}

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

const LoadingNote = () => {
  const t = useTranslations('bookPage');

  return (
    <p className="text-ink/50 py-[40px] text-center font-sans text-[13px] tracking-[-0.02em]">
      {t('booking.loading')}
    </p>
  );
};

/** Shown when the vendor booking module can't load — keep the user able to book. */
const BookingFallback = () => {
  const t = useTranslations('bookPage');

  return (
    <div className="border-ink/15 flex flex-col gap-[12px] border px-[24px] py-[28px]">
      <p className="text-ink font-serif text-[20px] leading-[1.1] md:text-[24px]">
        {t('booking.errorTitle')}
      </p>
      <p className="text-ink/60 font-sans text-[13px] leading-[1.5]">
        {t('booking.errorBody')}
      </p>
      <div className="flex flex-col gap-[4px] pt-[4px]">
        <a
          href="tel:+33251490599"
          className="text-ink font-sans text-[15px] underline underline-offset-2"
        >
          02 51 49 05 99
        </a>
        <a
          href="mailto:contact@leclosdupetitsaintthomas.com"
          className="text-ink/70 font-sans text-[13px] underline underline-offset-2"
        >
          contact@leclosdupetitsaintthomas.com
        </a>
      </div>
    </div>
  );
};

/**
 * Mounts a single OpenPro "Produit" availability widget into
 * `#widget-produit-<ui>`. The vendor `noyau-1.0.min.js` script (loaded once by
 * <BookingWidget/>) defines `window.AllianceReseaux` asynchronously, so we poll
 * until it's ready, initialise once (guarded by a `data-initialized` marker),
 * then wait for the widget to render. If the script or API never becomes
 * available within MAX_ATTEMPTS — or the loader errored (`scriptFailed`) — we
 * stop polling and show a contact fallback instead of an indefinite blank panel.
 */
export const OpenProEmbed = ({
  ui,
  langue = 'fr',
  scriptFailed = false,
}: {
  ui: OpenProUi;
  langue?: string;
  scriptFailed?: boolean;
}) => {
  const [status, setStatus] = useState<Status>('loading');

  useEffect(() => {
    if (scriptFailed) {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    // Returns true to stop polling (resolved or given up), false to keep going.
    const tick = (): boolean => {
      if (cancelled) {
        return true;
      }

      const el = document.querySelector<HTMLElement>(`#widget-produit-${ui}`);

      if (!el) {
        return false;
        // mount div not in the DOM yet
      }

      if (el.childNodes.length > 0) {
        // the vendor has rendered its content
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

        // wait for the widget to render its children
        return false;
      }

      // Initialised — waiting for the vendor to inject its DOM.
      const nextAttempt = advancePollAttempt(attempts);
      ({ attempts } = nextAttempt);

      if (nextAttempt.reachedLimit) {
        setStatus('error');

        return true;
      }

      return false;
    };

    // Reset and begin polling together so a ready vendor DOM cannot be overwritten
    // by a later loading reset. Cleanup can cancel the entire initialization.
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

  // The vendor mounts its popups at <body> (OUTSIDE React). If this widget
  // unmounts while one is open (tab switch / navigating away from /book), the
  // orphaned overlay nodes would otherwise keep the app-root scroll-lock observer
  // (SmoothScrollProvider) freezing the page. Remove them on unmount.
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
    <div className="lcst-booking-panel">
      <div id={`widget-produit-${ui}`} hidden={displayStatus === 'error'} />
      {displayStatus === 'loading' ? <LoadingNote /> : null}
      {displayStatus === 'error' ? <BookingFallback /> : null}
    </div>
  );
};
