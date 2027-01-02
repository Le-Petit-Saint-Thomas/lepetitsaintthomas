import { cn } from 'lpst-ui/lib/utils';
import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { MenuViewer } from '@/components/menu-viewer';
import { TakeawayViewer } from '@/components/takeaway-viewer';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';

type MenuTab = 'menu' | 'takeaway';

const MENU_TABS: readonly MenuTab[] = ['menu', 'takeaway'];

const toggle = (active: boolean) =>
  cn(
    'font-barlow flex w-full flex-col border px-6 py-3 text-center text-xs leading-snug font-semibold tracking-[0.14em] uppercase transition-colors duration-300',
    active
      ? 'text-primary border-white bg-white'
      : 'hover:text-primary border-white text-white hover:bg-white'
  );

export const MenuSection = ({ locale }: { readonly locale: Locale }) => {
  const t = getTranslations(locale, 'menu');
  const [tab, setTab] = useState<MenuTab>('menu');
  const tabRefs = useRef<Partial<Record<MenuTab, HTMLButtonElement | null>>>(
    {}
  );

  const onTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    current: MenuTab
  ) => {
    const idx = MENU_TABS.indexOf(current);
    let next: MenuTab | undefined;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = MENU_TABS[(idx + 1) % MENU_TABS.length];
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = MENU_TABS[(idx - 1 + MENU_TABS.length) % MENU_TABS.length];
    } else if (event.key === 'Home') {
      const [first] = MENU_TABS;
      next = first;
    } else if (event.key === 'End') {
      next = MENU_TABS.at(-1);
    }

    if (next !== undefined) {
      event.preventDefault();
      setTab(next);
      tabRefs.current[next]?.focus();
    }
  };

  return (
    <>
      <section className="bg-primary text-white">
        <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-5 pt-28 pb-12 text-center md:pt-36">
          <h1 className="font-serif text-[44px] leading-[1.05] italic md:text-[64px]">
            {t('section.title')}
          </h1>
          <p className="font-barlow text-sm font-light">
            {t('section.selectMenu')}
          </p>
          <div
            className="grid w-full gap-3 sm:grid-cols-2"
            role="tablist"
            aria-label={t('section.selectMenu')}
          >
            <button
              ref={(el) => {
                tabRefs.current.menu = el;
              }}
              id="menu-tab-menu"
              type="button"
              role="tab"
              aria-selected={tab === 'menu'}
              aria-controls="menu-panel-viewer"
              tabIndex={tab === 'menu' ? 0 : -1}
              onClick={() => setTab('menu')}
              onKeyDown={(e) => onTabKeyDown(e, 'menu')}
              className={toggle(tab === 'menu')}
            >
              {t('section.tabMenuLine1')}
              <span className="lowercase">{t('section.tabMenuLine2')}</span>
            </button>
            <button
              ref={(el) => {
                tabRefs.current.takeaway = el;
              }}
              id="menu-tab-takeaway"
              type="button"
              role="tab"
              aria-selected={tab === 'takeaway'}
              aria-controls="menu-panel-viewer"
              tabIndex={tab === 'takeaway' ? 0 : -1}
              onClick={() => setTab('takeaway')}
              onKeyDown={(e) => onTabKeyDown(e, 'takeaway')}
              className={toggle(tab === 'takeaway')}
            >
              {t('section.tabTakeawayLine1')}
              <span className="lowercase">{t('section.tabTakeawayLine2')}</span>
            </button>
          </div>
        </div>
      </section>

      <div
        id="menu-panel-viewer"
        role="tabpanel"
        aria-labelledby={tab === 'menu' ? 'menu-tab-menu' : 'menu-tab-takeaway'}
      >
        {tab === 'menu' ? (
          <MenuViewer locale={locale} />
        ) : (
          <TakeawayViewer locale={locale} />
        )}
      </div>
    </>
  );
};
