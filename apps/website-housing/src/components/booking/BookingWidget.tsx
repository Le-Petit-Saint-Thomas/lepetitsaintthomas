"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import Script from "next/script";
import { useTranslations } from "next-intl";
import { OpenProEmbed, type OpenProUi } from "./openpro-embed";

type BookingTab = { key: string; ui: OpenProUi; labelKey: string };

const TABS: ReadonlyArray<BookingTab> = [
  { key: "le-clos", ui: "OSMB-131925-1", labelKey: "booking.tabLeClos" },
  { key: "villa-arty", ui: "OSMB-131925-2", labelKey: "booking.tabVillaArty" },
  { key: "atelier", ui: "OSMB-131925-3", labelKey: "booking.tabAtelier" },
];

/**
 * Booking panel for the /book page: an accessible 3-housing tab switcher whose
 * active tab mounts the matching OpenPro availability widget. The vendor loader
 * script is rendered once; only the active widget is mounted (one API init).
 */
export function BookingWidget() {
  const t = useTranslations("bookPage");
  const [active, setActive] = useState(0);
  const [scriptFailed, setScriptFailed] = useState(false);
  const base = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const last = TABS.length - 1;
    let next = active;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = active === last ? 0 : active + 1;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = active === 0 ? last : active - 1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = last;
        break;
      default:
        return;
    }
    e.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="flex w-full flex-col gap-[24px] md:gap-[30px]">
      <Script
        src="https://gadget.open-system.fr/widgets-libs/rel/noyau-1.0.min.js"
        strategy="afterInteractive"
        onError={() => setScriptFailed(true)}
      />

      <p className="text-label text-ink/50">{t("booking.selectProperty")}</p>

      <div
        role="tablist"
        aria-label={t("booking.selectProperty")}
        className="flex flex-wrap items-end gap-x-[28px] gap-y-[8px] border-b border-ink/15"
      >
        {TABS.map((tab, i) => {
          const selected = active === i;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              id={`${base}-tab-${i}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${i}`}
              tabIndex={selected ? 0 : -1}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              onClick={() => setActive(i)}
              onKeyDown={onKeyDown}
              className={`relative -mb-px pb-[10px] font-serif text-[22px] leading-none transition-colors after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:bg-ink after:transition-opacity md:text-[26px] ${
                selected
                  ? "text-ink after:opacity-100"
                  : "text-ink/35 after:opacity-0 hover:text-ink/70"
              }`}
            >
              {t(tab.labelKey)}
            </button>
          );
        })}
      </div>

      {TABS.map((tab, i) => (
        <div
          key={tab.key}
          role="tabpanel"
          id={`${base}-panel-${i}`}
          aria-labelledby={`${base}-tab-${i}`}
          hidden={active !== i}
        >
          {/* langue is pinned to OpenPro's default 'fr': this account's
              availability/pricing + i18n feeds are only configured in French
              (the `_en` vendor endpoints are blocked/empty), so an English
              visitor still gets a working, French-labelled calendar. */}
          {active === i ? (
            <OpenProEmbed ui={tab.ui} scriptFailed={scriptFailed} />
          ) : null}
        </div>
      ))}
    </div>
  );
}
