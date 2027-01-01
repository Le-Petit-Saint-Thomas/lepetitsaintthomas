import 'vanilla-cookieconsent/dist/cookieconsent.css';
import '@/components/cookie-consent-theme.css';
import { useEffect } from 'react';
import * as CookieConsentLib from 'vanilla-cookieconsent';

import type { Locale } from '@/i18n/routing';
import { reportWebVitalsToGA4 } from '@/lib/web-vitals';

declare global {
  interface Window {
    readonly __LPST_PUBLIC_CONFIG__?: { readonly gaId?: string };
  }
}

const resolveMeasurementId = (explicitId?: string): string | undefined => {
  if (explicitId) {
    return explicitId;
  }

  if (typeof window !== 'undefined' && window.__LPST_PUBLIC_CONFIG__?.gaId) {
    return window.__LPST_PUBLIC_CONFIG__.gaId;
  }

  return undefined;
};

const loadGoogleAnalytics = (measurementId?: string) => {
  const id = resolveMeasurementId(measurementId);

  if (!id) {
    return;
  }

  window[`ga-disable-${id}`] = false;

  if (document.querySelector('#ga-gtag')) {
    return;
  }

  const lib = document.createElement('script');
  lib.id = 'ga-gtag';
  lib.async = true;
  lib.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(lib);

  const init = document.createElement('script');
  init.id = 'ga-init';
  init.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config',${JSON.stringify(id)},{anonymize_ip:true});`;
  document.head.append(init);

  reportWebVitalsToGA4();
};

const disableGoogleAnalytics = (measurementId?: string) => {
  const id = resolveMeasurementId(measurementId);

  if (id) {
    window[`ga-disable-${id}`] = true;
  }
};

export const CookieConsentBanner = ({
  locale,
  measurementId,
}: {
  readonly locale: Locale;
  readonly measurementId?: string;
}) => {
  useEffect(() => {
    const lang = locale === 'en' ? 'en' : 'fr';

    const onOpenPreferences = () => {
      CookieConsentLib.showPreferences();
    };

    window.addEventListener('lpst:open-cookie-preferences', onOpenPreferences);

    if (document.querySelector('#cc-main')) {
      void CookieConsentLib.setLanguage(lang, true);

      return () => {
        window.removeEventListener(
          'lpst:open-cookie-preferences',
          onOpenPreferences
        );
      };
    }

    void CookieConsentLib.run({
      categories: {
        analytics: {
          services: {
            ga: {
              label: 'Google Analytics (GA4)',
              onAccept: () => loadGoogleAnalytics(measurementId),
              onReject: () => disableGoogleAnalytics(measurementId),
            },
          },
        },
        necessary: {
          enabled: true,
          readOnly: true,
        },
      },
      guiOptions: {
        consentModal: {
          equalWeightButtons: true,
          flipButtons: false,
          layout: 'box',
          position: 'bottom right',
        },
        preferencesModal: {
          equalWeightButtons: true,
          flipButtons: false,
          layout: 'box',
        },
      },
      language: {
        default: lang,
        translations: {
          en: {
            consentModal: {
              acceptAllBtn: 'Accept all',
              acceptNecessaryBtn: 'Reject all',
              description:
                'We use a few cookies to measure site traffic and improve your visit. You choose what you accept.',
              showPreferencesBtn: 'Customise',
              title: 'Welcome to Le Petit Saint Thomas',
            },
            preferencesModal: {
              acceptAllBtn: 'Accept all',
              acceptNecessaryBtn: 'Reject all',
              closeIconLabel: 'Close',
              savePreferencesBtn: 'Save my choices',
              sections: [
                {
                  description:
                    'These cookies are essential for the site to work properly. They are always active.',
                  linkedCategory: 'necessary',
                  title: 'Strictly necessary cookies',
                },
                {
                  description:
                    'These cookies help us understand how the site is used, so we can improve it (Google Analytics).',
                  linkedCategory: 'analytics',
                  title: 'Audience measurement',
                },
              ],
              title: 'Cookie settings',
            },
          },
          fr: {
            consentModal: {
              acceptAllBtn: 'Tout accepter',
              acceptNecessaryBtn: 'Tout refuser',
              description:
                "Nous utilisons quelques cookies pour mesurer l'audience du site et améliorer votre visite. Vous choisissez ce que vous acceptez.",
              showPreferencesBtn: 'Personnaliser',
              title: 'Bienvenue au Petit Saint Thomas',
            },
            preferencesModal: {
              acceptAllBtn: 'Tout accepter',
              acceptNecessaryBtn: 'Tout refuser',
              closeIconLabel: 'Fermer',
              savePreferencesBtn: 'Enregistrer mes choix',
              sections: [
                {
                  description:
                    'Ces cookies sont indispensables au bon fonctionnement du site. Ils sont toujours actifs.',
                  linkedCategory: 'necessary',
                  title: 'Cookies strictement nécessaires',
                },
                {
                  description:
                    "Ces cookies nous aident à comprendre comment le site est utilisé, afin de l'améliorer (Google Analytics).",
                  linkedCategory: 'analytics',
                  title: "Mesure d'audience",
                },
              ],
              title: 'Gestion des cookies',
            },
          },
        },
      },
    });

    return () => {
      window.removeEventListener(
        'lpst:open-cookie-preferences',
        onOpenPreferences
      );
    };
  }, [locale, measurementId]);

  return null;
};
