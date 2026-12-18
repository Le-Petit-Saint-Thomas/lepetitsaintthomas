import { useEffect } from 'react';
import * as CookieConsent from 'vanilla-cookieconsent';

import type { Locale } from '@/i18n/routing';
import { enableAnalytics, disableAnalytics } from '@/lib/analytics';

import 'vanilla-cookieconsent/dist/cookieconsent.css';
import './cookie-consent.css';

export const CookieConsentBanner = ({
  locale,
  translations,
}: {
  readonly locale: Locale;
  readonly translations: Readonly<Record<Locale, CookieConsent.Translation>>;
}) => {
  useEffect(() => {
    const onOpenPreferences = () => {
      CookieConsent.showPreferences();
    };

    window.addEventListener('lpst:open-cookie-preferences', onOpenPreferences);

    if (document.querySelector('#cc-main')) {
      void CookieConsent.setLanguage(locale, true);

      return () => {
        window.removeEventListener(
          'lpst:open-cookie-preferences',
          onOpenPreferences
        );
      };
    }

    const syncAnalytics = () => {
      if (CookieConsent.acceptedCategory('analytics')) {
        enableAnalytics();
      } else {
        disableAnalytics();
      }
    };

    void CookieConsent.run({
      categories: {
        analytics: {},
        necessary: { enabled: true, readOnly: true },
      },
      guiOptions: {
        consentModal: {
          equalWeightButtons: true,
          flipButtons: false,
          layout: 'box wide',
          position: 'bottom left',
        },
        preferencesModal: {
          equalWeightButtons: true,
          flipButtons: false,
          layout: 'box',
          position: 'right',
        },
      },
      language: {
        default: locale,
        translations: {
          en: translations.en,
          fr: translations.fr,
        },
      },
      onChange: syncAnalytics,
      onConsent: syncAnalytics,
    });

    return () => {
      window.removeEventListener(
        'lpst:open-cookie-preferences',
        onOpenPreferences
      );
    };
  }, [locale, translations]);

  return null;
};
