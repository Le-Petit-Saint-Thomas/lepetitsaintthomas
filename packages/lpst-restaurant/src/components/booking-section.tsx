import { cn } from 'lpst-ui/lib/utils';
import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';

import { ReservationForm } from '@/components/reservation-form';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';

export type FormType = 'restaurant' | 'catering';

const TABS: readonly FormType[] = ['restaurant', 'catering'];

const toggle = (active: boolean) =>
  cn(
    'font-barlow flex w-full flex-col border px-6 py-3 text-center text-xs leading-snug font-semibold tracking-[0.14em] uppercase transition-colors duration-300',
    active
      ? 'text-primary border-white bg-white'
      : 'hover:text-primary border-white text-white hover:bg-white'
  );

export const BookingSection = ({
  initialType = 'restaurant',
  locale,
}: {
  readonly initialType?: FormType;
  readonly locale: Locale;
}) => {
  const t = getTranslations(locale, 'booking');
  const [selection, setSelection] = useState<{
    readonly base: FormType;
    readonly value: FormType;
  }>({ base: initialType, value: initialType });
  const formType =
    selection.base === initialType ? selection.value : initialType;
  const setFormType = (value: FormType) =>
    setSelection({ base: initialType, value });
  const tabRefs = useRef<Partial<Record<FormType, HTMLButtonElement | null>>>(
    {}
  );

  const onTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    current: FormType
  ) => {
    const idx = TABS.indexOf(current);
    let next: FormType | undefined;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = TABS[(idx + 1) % TABS.length];
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = TABS[(idx - 1 + TABS.length) % TABS.length];
    } else if (event.key === 'Home') {
      const [first] = TABS;
      next = first;
    } else if (event.key === 'End') {
      next = TABS.at(-1);
    }

    if (next !== undefined) {
      event.preventDefault();
      setFormType(next);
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
            {t('section.selectForm')}
          </p>
          <div
            className="grid w-full gap-3 sm:grid-cols-2"
            role="tablist"
            aria-label={t('section.selectForm')}
          >
            <button
              ref={(el) => {
                tabRefs.current.restaurant = el;
              }}
              id="booking-tab-restaurant"
              type="button"
              role="tab"
              aria-selected={formType === 'restaurant'}
              aria-controls="booking-panel-form"
              tabIndex={formType === 'restaurant' ? 0 : -1}
              onClick={() => setFormType('restaurant')}
              onKeyDown={(e) => onTabKeyDown(e, 'restaurant')}
              className={toggle(formType === 'restaurant')}
            >
              {t('section.tabReserveLine1')}
              <span className="lowercase">{t('section.tabReserveLine2')}</span>
            </button>
            <button
              ref={(el) => {
                tabRefs.current.catering = el;
              }}
              id="booking-tab-catering"
              type="button"
              role="tab"
              aria-selected={formType === 'catering'}
              aria-controls="booking-panel-form"
              tabIndex={formType === 'catering' ? 0 : -1}
              onClick={() => setFormType('catering')}
              onKeyDown={(e) => onTabKeyDown(e, 'catering')}
              className={toggle(formType === 'catering')}
            >
              {t('section.tabQuoteLine1')}
              <span className="lowercase">{t('section.tabQuoteLine2')}</span>
            </button>
          </div>
          <p className="font-barlow text-sm font-light">
            {t('section.footnotePre')}{' '}
            <a
              href="tel:+33251490599"
              className="font-medium underline-offset-2 hover:underline"
            >
              02 51 49 05 99
            </a>{' '}
            {t('section.footnoteMid')}{' '}
            <a
              href="mailto:reservationssaintthomas@gmail.com"
              className="font-medium underline-offset-2 hover:underline"
            >
              reservationssaintthomas@gmail.com
            </a>
          </p>
        </div>
      </section>

      <div
        id="booking-panel-form"
        role="tabpanel"
        aria-labelledby={
          formType === 'restaurant'
            ? 'booking-tab-restaurant'
            : 'booking-tab-catering'
        }
      >
        <ReservationForm locale={locale} priority variant={formType} />
      </div>
    </>
  );
};
