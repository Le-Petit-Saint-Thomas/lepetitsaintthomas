import { FC, useEffect } from 'react';
import { useLocale } from 'next-intl';
import * as CookieConsentLib from 'vanilla-cookieconsent';
import { reportWebVitalsToGA4 } from '@/lib/webVitals';

const MEASUREMENT_ID = process.env.NEXT_PUBLIC_MEASUREMENT_ID;

// Inject Google Analytics (GA4). Only called from the analytics service's
// onAccept callback, so gtag never loads before the visitor consents.
const loadGoogleAnalytics = () => {
  if (!MEASUREMENT_ID) {
    return;
  }

  // Re-enable tracking if it was previously turned off.
  (window as unknown as Record<string, boolean>)[
    `ga-disable-${MEASUREMENT_ID}`
  ] = false;

  if (document.getElementById('ga-gtag')) {
    return;
  }

  const lib = document.createElement('script');
  lib.id = 'ga-gtag';
  lib.async = true;
  lib.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.appendChild(lib);

  const init = document.createElement('script');
  init.id = 'ga-init';
  init.innerHTML = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${MEASUREMENT_ID}',{anonymize_ip:true});`;
  document.head.appendChild(init);

  // Now that gtag exists (and the visitor consented), report Core Web Vitals
  // with attribution to GA4 — used to pin down the poor field CLS.
  reportWebVitalsToGA4();
};

// Revoking analytics consent disables any further GA tracking.
const disableGoogleAnalytics = () => {
  if (MEASUREMENT_ID) {
    (window as unknown as Record<string, boolean>)[
      `ga-disable-${MEASUREMENT_ID}`
    ] = true;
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
    if (document.getElementById('cc-main')) {
      CookieConsentLib.setLanguage(lang, true);
      return;
    }

    CookieConsentLib.run({
      guiOptions: {
        consentModal: {
          layout: 'box',
          position: 'bottom right',
          equalWeightButtons: true,
          flipButtons: false,
        },
        preferencesModal: {
          layout: 'box',
          equalWeightButtons: true,
          flipButtons: false,
        },
      },
      categories: {
        necessary: {
          enabled: true,
          readOnly: true,
        },
        analytics: {
          services: {
            ga: {
              label: 'Google Analytics (GA4)',
              onAccept: loadGoogleAnalytics,
              onReject: disableGoogleAnalytics,
            },
          },
        },
      },
      language: {
        default: lang,
        translations: {
          fr: {
            consentModal: {
              title: 'Bienvenue au Petit Saint Thomas',
              description:
                "Nous utilisons quelques cookies pour mesurer l'audience du site et améliorer votre visite. Vous choisissez ce que vous acceptez.",
              acceptAllBtn: 'Tout accepter',
              acceptNecessaryBtn: 'Tout refuser',
              showPreferencesBtn: 'Personnaliser',
            },
            preferencesModal: {
              title: 'Gestion des cookies',
              acceptAllBtn: 'Tout accepter',
              acceptNecessaryBtn: 'Tout refuser',
              savePreferencesBtn: 'Enregistrer mes choix',
              closeIconLabel: 'Fermer',
              sections: [
                {
                  title: 'Cookies strictement nécessaires',
                  description:
                    'Ces cookies sont indispensables au bon fonctionnement du site. Ils sont toujours actifs.',
                  linkedCategory: 'necessary',
                },
                {
                  title: "Mesure d'audience",
                  description:
                    "Ces cookies nous aident à comprendre comment le site est utilisé, afin de l'améliorer (Google Analytics).",
                  linkedCategory: 'analytics',
                },
              ],
            },
          },
          en: {
            consentModal: {
              title: 'Welcome to Le Petit Saint Thomas',
              description:
                'We use a few cookies to measure site traffic and improve your visit. You choose what you accept.',
              acceptAllBtn: 'Accept all',
              acceptNecessaryBtn: 'Reject all',
              showPreferencesBtn: 'Customise',
            },
            preferencesModal: {
              title: 'Cookie settings',
              acceptAllBtn: 'Accept all',
              acceptNecessaryBtn: 'Reject all',
              savePreferencesBtn: 'Save my choices',
              closeIconLabel: 'Close',
              sections: [
                {
                  title: 'Strictly necessary cookies',
                  description:
                    'These cookies are essential for the site to work properly. They are always active.',
                  linkedCategory: 'necessary',
                },
                {
                  title: 'Audience measurement',
                  description:
                    'These cookies help us understand how the site is used, so we can improve it (Google Analytics).',
                  linkedCategory: 'analytics',
                },
              ],
            },
          },
        },
      },
    });
  }, [locale]);

  return null;
};
