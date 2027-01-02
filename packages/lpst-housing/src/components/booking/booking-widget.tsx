import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';

import { OpenProEmbed } from './openpro-embed';
import type { OpenProUi } from './openpro-embed';

const OPENPRO_SCRIPT_SRC =
  'https://gadget.open-system.fr/widgets-libs/rel/noyau-1.0.min.js';

interface BookingTab {
  readonly key: string;
  readonly ui: OpenProUi;
  readonly labelKey: string;
}

const TABS: readonly BookingTab[] = [
  { key: 'le-clos', labelKey: 'booking.tabLeClos', ui: 'OSMB-131925-1' },
  { key: 'villa-arty', labelKey: 'booking.tabVillaArty', ui: 'OSMB-131925-2' },
  { key: 'atelier', labelKey: 'booking.tabAtelier', ui: 'OSMB-131925-3' },
];

export const BookingWidget = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'bookPage');
  const [active, setActive] = useState(0);
  const [scriptFailed, setScriptFailed] = useState(false);
  const base = useId();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${OPENPRO_SCRIPT_SRC}"]`
    );

    if (!existing && window.AllianceReseaux === undefined) {
      const script = document.createElement('script');
      script.src = OPENPRO_SCRIPT_SRC;
      script.async = true;
      script.addEventListener('error', () => setScriptFailed(true));
      document.head.append(script);
    }

    return () => {
      if (
        window.AllianceReseaux !== undefined ||
        window.__lpstOpenProLangue !== undefined
      ) {
        window.__lpstOpenProStale = true;
      }
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = TABS.length - 1;
    let next: number;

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

  const openProLangue = locale === 'en' ? 'uk' : 'fr';
  const embedLabels = {
    errorBody: t('booking.errorBody'),
    errorTitle: t('booking.errorTitle'),
    loading: t('booking.loading'),
  };

  return (
    <div className="flex w-full flex-col gap-[24px] md:gap-[30px]">
      <p className="text-label text-ink/65">{t('booking.selectProperty')}</p>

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
              className={`after:bg-ink focus-visible:outline-ink relative -mb-px cursor-pointer pb-[10px] font-serif text-[22px] leading-none transition-colors after:absolute after:inset-x-0 after:bottom-[-1px] after:h-[2px] after:transition-opacity focus-visible:outline-2 focus-visible:outline-offset-4 md:text-[26px] ${
                selected
                  ? 'text-ink after:opacity-100'
                  : 'text-ink/55 hover:text-ink/80 after:opacity-0'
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
          {active === i ? (
            <OpenProEmbed
              key={openProLangue}
              ui={tab.ui}
              langue={openProLangue}
              scriptFailed={scriptFailed}
              labels={embedLabels}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
};
