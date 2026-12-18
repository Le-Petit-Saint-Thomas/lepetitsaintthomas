import { cn } from 'lpst-ui/lib/utils';
import { useState } from 'react';

import { ReservationForm } from '@/components/reservation-form';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';

export type FormType = 'restaurant' | 'catering';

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
  const [formType, setFormType] = useState<FormType>(initialType);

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
          <div className="grid w-full gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setFormType('restaurant')}
              className={toggle(formType === 'restaurant')}
            >
              {t('section.tabReserveLine1')}
              <span className="lowercase">{t('section.tabReserveLine2')}</span>
            </button>
            <button
              type="button"
              onClick={() => setFormType('catering')}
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

      <ReservationForm locale={locale} priority variant={formType} />
    </>
  );
};
