'use client';

import { useTranslations } from 'next-intl';
import Script from 'next/script';
import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { OpenProEmbed } from './openpro-embed';
import type { OpenProUi } from './openpro-embed';

interface BookingTab {
  key: string;
  ui: OpenProUi;
  labelKey: string;
}

const TABS: readonly BookingTab[] = [
  { key: 'le-clos', labelKey: 'booking.tabLeClos', ui: 'OSMB-131925-1' },
  { key: 'villa-arty', labelKey: 'booking.tabVillaArty', ui: 'OSMB-131925-2' },
  { key: 'atelier', labelKey: 'booking.tabAtelier', ui: 'OSMB-131925-3' },
];

/**
 * Booking panel for the /book page: an accessible 3-housing tab switcher whose
 * active tab mounts the matching OpenPro availability widget. The vendor loader
 * script is rendered once; only the active widget is mounted (one API init).
 */
export const BookingWidget = () => {
  const t = useTranslations('bookPage');
  const [active, setActive] = useState(0);
  const [scriptFailed, setScriptFailed] = useState(false);
  const base = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = TABS.length - 1;
    let next = active;

    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown': {
        next = active === last ? 0 : active + 1;
        break;
      }

      case 'ArrowLeft':
      case 'ArrowUp': {
        next = active === 0 ? last : active - 1;
        break;
      }

      case 'Home': {
        next = 0;
        break;
      }

      case 'End': {
        next = last;
        break;
      }

      default: {
        return;
      }
    }

    e.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="flex w-full flex-col gap-[24px] md:gap-[30px]">
      <Script
        src="https://gadget.open-system.fr/widgets-libs/rel/noyau-1.0.min.js"
        strategy="afterInteractive"
        onError={() => setScriptFailed(true)}
      />

      <p className="text-label text-ink/50">{t('booking.selectProperty')}</p>

      <div
        role="tablist"
        aria-label={t('booking.selectProperty')}
        className="border-ink/15 flex flex-wrap items-end gap-x-[28px] gap-y-[8px] border-b"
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
              className={`after:bg-ink relative -mb-px pb-[10px] font-serif text-[22px] leading-none transition-colors after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:transition-opacity md:text-[26px] ${
                selected
                  ? 'text-ink after:opacity-100'
                  : 'text-ink/35 hover:text-ink/70 after:opacity-0'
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
};
