"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

/** Alliance-Réseaux / OpenPro product references — one per housing. */
export type OpenProUi = "OSMB-131925-1" | "OSMB-131925-2" | "OSMB-131925-3";

type OpenProWidget = {
  PreApp: (key: string, value: string) => void;
  Initialise: () => void;
};
type AllianceReseauxApi = {
  Widget: {
    Instance: (kind: string, opts: Record<string, unknown>) => OpenProWidget;
  };
};

/** Le Clos's OpenPro account constants (cart id + integration id). */
const COMMON_OPTS = { idPanier: "MQUxMTE", idIntegration: 316 } as const;
const POLL_MS = 250;
const MAX_ATTEMPTS = 48; // ~12s before we give up and show the fallback

/** Returns the vendor API only once it's fully ready (Widget.Instance defined). */
function getReadyApi(): AllianceReseauxApi | undefined {
  const api = (window as unknown as Record<string, unknown>)[
    "AllianceReseaux"
  ] as AllianceReseauxApi | undefined;
  if (api && api.Widget && typeof api.Widget.Instance === "function") return api;
  return undefined;
}

type Status = "loading" | "ready" | "error";

/**
 * Mounts a single OpenPro "Produit" availability widget into
 * `#widget-produit-<ui>`. The vendor `noyau-1.0.min.js` script (loaded once by
 * <BookingWidget/>) defines `window.AllianceReseaux` asynchronously, so we poll
 * until it's ready, initialise once (guarded by a `data-initialized` marker),
 * then wait for the widget to render. If the script or API never becomes
 * available within MAX_ATTEMPTS — or the loader errored (`scriptFailed`) — we
 * stop polling and show a contact fallback instead of an indefinite blank panel.
 */
export function OpenProEmbed({
  ui,
  langue = "fr",
  scriptFailed = false,
}: {
  ui: OpenProUi;
  langue?: string;
  scriptFailed?: boolean;
}) {
  const [status, setStatus] = useState<Status>("loading");

  useEffect(() => {
    if (scriptFailed) {
      setStatus("error");
      return;
    }

    let cancelled = false;
    let attempts = 0;
    let intervalId: ReturnType<typeof setInterval> | undefined;

    // Returns true to stop polling (resolved or given up), false to keep going.
    const tick = (): boolean => {
      if (cancelled) return true;

      const el = document.getElementById(`widget-produit-${ui}`);
      if (!el) return false; // mount div not in the DOM yet

      if (el.childNodes.length > 0) {
        setStatus("ready"); // the vendor has rendered its content
        return true;
      }

      if (el.getAttribute("data-initialized") !== "true") {
        const api = getReadyApi();
        if (!api) {
          if (++attempts >= MAX_ATTEMPTS) {
            setStatus("error");
            return true;
          }
          return false;
        }

        const widget = api.Widget.Instance("Produit", { ...COMMON_OPTS, langue, ui });
        widget.PreApp("panier.target", "_blank");
        widget.Initialise();
        el.setAttribute("data-initialized", "true");
        return false; // wait for the widget to render its children
      }

      // Initialised — waiting for the vendor to inject its DOM.
      if (++attempts >= MAX_ATTEMPTS) {
        setStatus("error");
        return true;
      }
      return false;
    };

    setStatus("loading");
    if (!tick()) {
      intervalId = setInterval(() => {
        if (tick() && intervalId !== undefined) clearInterval(intervalId);
      }, POLL_MS);
    }

    return () => {
      cancelled = true;
      if (intervalId !== undefined) clearInterval(intervalId);
    };
  }, [ui, langue, scriptFailed]);

  // The vendor mounts its popups at <body> (OUTSIDE React). If this widget
  // unmounts while one is open (tab switch / navigating away from /book), the
  // orphaned overlay nodes would otherwise keep the app-root scroll-lock observer
  // (SmoothScrollProvider) freezing the page. Remove them on unmount.
  useEffect(() => {
    return () => {
      document
        .querySelectorAll(".OsPanierPopIn.os-overlay, .os-overlay-mask")
        .forEach((node) => node.remove());
    };
  }, []);

  return (
    <div className="lcst-booking-panel">
      <div id={`widget-produit-${ui}`} hidden={status === "error"} />
      {status === "loading" ? <LoadingNote /> : null}
      {status === "error" ? <BookingFallback /> : null}
    </div>
  );
}

function LoadingNote() {
  const t = useTranslations("bookPage");
  return (
    <p className="py-[40px] text-center font-sans text-[13px] tracking-[-0.02em] text-ink/50">
      {t("booking.loading")}
    </p>
  );
}

/** Shown when the vendor booking module can't load — keep the user able to book. */
function BookingFallback() {
  const t = useTranslations("bookPage");
  return (
    <div className="flex flex-col gap-[12px] border border-ink/15 px-[24px] py-[28px]">
      <p className="font-serif text-[20px] leading-[1.1] text-ink md:text-[24px]">
        {t("booking.errorTitle")}
      </p>
      <p className="font-sans text-[13px] leading-[1.5] text-ink/60">
        {t("booking.errorBody")}
      </p>
      <div className="flex flex-col gap-[4px] pt-[4px]">
        <a href="tel:+33251490599" className="font-sans text-[15px] text-ink underline underline-offset-2">
          02 51 49 05 99
        </a>
        <a
          href="mailto:contact@leclosdupetitsaintthomas.com"
          className="font-sans text-[13px] text-ink/70 underline underline-offset-2"
        >
          contact@leclosdupetitsaintthomas.com
        </a>
      </div>
    </div>
  );
}
