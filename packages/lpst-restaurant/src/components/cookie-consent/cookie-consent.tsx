import { useLocale } from 'next-intl';
import type { FC } from 'react';
import { useEffect } from 'react';
import * as CookieConsentLib from 'vanilla-cookieconsent';

import { reportWebVitalsToGA4 } from '@/lib/web-vitals';

const MEASUREMENT_ID = process.env.NEXT_PUBLIC_MEASUREMENT_ID;

// Inject Google Analytics (GA4). Only called from the analytics service's
// onAccept callback, so gtag never loads before the visitor consents.
const loadGoogleAnalytics = () => {
  if (!MEASUREMENT_ID) {
    return;
  }

  // Re-enable tracking if it was previously turned off.
  window[`ga-disable-${MEASUREMENT_ID}`] = false;

  if (document.querySelector('#ga-gtag')) {
    return;
  }

  const lib = document.createElement('script');
  lib.id = 'ga-gtag';
  lib.async = true;
  lib.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.append(lib);

  const init = document.createElement('script');
  init.id = 'ga-init';
  init.innerHTML = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${MEASUREMENT_ID}',{anonymize_ip:true});`;
  document.head.append(init);

  // Now that gtag exists (and the visitor consented), report Core Web Vitals
  // with attribution to GA4 — used to pin down the poor field CLS.
  reportWebVitalsToGA4();
};

// Revoking analytics consent disables any further GA tracking.
const disableGoogleAnalytics = () => {
  if (MEASUREMENT_ID) {
    window[`ga-disable-${MEASUREMENT_ID}`] = true;
  }
};

/**
 * Cookie consent banner powered by vanilla-cookieconsent (orestbida). Styling:
 * the library base CSS + `src/components/cookie-consent-theme.css` (both loaded
 * by CookieConsentMount). Google Analytics is wired as a service so it only
 * loads once the visitor accepts.
 */
export const CookieConsent: FC = () => {
  const locale = useLocale();
  useEffect(() => {
    const lang = locale === 'en' ? 'en' : 'fr';

    // Already initialised (e.g. after a client-side locale switch, or React
    // strict-mode's double-invocation): the library is meant to run() once, so
    // just swap the displayed language. Re-running is a no-op while #cc-main
    // exists, which is what left the banner stuck in the first locale (FR on EN).
    if (document.querySelector('#cc-main')) {
      CookieConsentLib.setLanguage(lang, true);

      return;
    }

    CookieConsentLib.run({
      categories: {
        analytics: {
          services: {
            ga: {
              label: 'Google Analytics (GA4)',
              onAccept: loadGoogleAnalytics,
              onReject: disableGoogleAnalytics,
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
  }, [locale]);

  return null;
};
