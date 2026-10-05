'use client';

import { cn } from '@lpst/shared-ui/utils';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { MenuViewer } from '@/components/menu-viewer';
import { TakeawayViewer } from '@/components/takeaway-viewer';

type MenuTab = 'menu' | 'takeaway';

const toggle = (active: boolean) =>
  cn(
    'font-barlow flex w-full flex-col border px-6 py-3 text-center text-xs leading-snug font-semibold tracking-[0.14em] uppercase transition-colors duration-300',
    active
      ? 'text-primary border-white bg-white'
      : 'hover:text-primary border-white text-white hover:bg-white'
  );

/**
 * Menu page: terracotta header with a toggle between the regular/seasonal menus
 * and the takeaway menu, mirroring BookingSection's segmented control. The
 * selected viewer renders below; the inactive one is unmounted (each fetches
 * its own PDFs via SWR on mount).
 */
export const MenuSection = () => {
  const t = useTranslations('menu');
  const [tab, setTab] = useState<MenuTab>('menu');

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
              type="button"
              role="tab"
              aria-selected={tab === 'menu'}
              onClick={() => setTab('menu')}
              className={toggle(tab === 'menu')}
            >
              {t('section.tabMenuLine1')}
              <span className="lowercase">{t('section.tabMenuLine2')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'takeaway'}
              onClick={() => setTab('takeaway')}
              className={toggle(tab === 'takeaway')}
            >
              {t('section.tabTakeawayLine1')}
              <span className="lowercase">{t('section.tabTakeawayLine2')}</span>
            </button>
          </div>
        </div>
      </section>

      {tab === 'menu' ? <MenuViewer /> : <TakeawayViewer />}
    </>
  );
};
