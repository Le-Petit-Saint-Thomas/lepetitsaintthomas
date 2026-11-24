'use client';

import { useLocale, useMessages } from 'next-intl';
import { useEffect } from 'react';
import * as CookieConsent from 'vanilla-cookieconsent';

import { enableAnalytics, disableAnalytics } from '@/lib/analytics';

import 'vanilla-cookieconsent/dist/cookieconsent.css';
import './cookie-consent.css';

/**
 * GDPR/CNIL cookie banner (vanilla-cookieconsent, orestbida) re-skinned to the
 * Bellevoire palette via cookie-consent.css. Strings live in the `cookieConsent`
 * namespace of the base catalog (messages/<locale>.json) so they ride next-intl
 * like the rest of the chrome; we feed the active locale's block straight into
 * the library's single-language translations map.
 *
 * Two categories: `necessary` (read-only — the OpenPro booking cart can't be
 * opted out of) and `analytics` (opt-in, currently a placeholder for future
 * audience measurement the privacy policy already announces). Reopen the panel
 * anywhere with an element carrying `data-cc="show-preferencesModal"` (see the
 * footer "Cookies" link) — no extra wiring needed.
 */
export const CookieConsentBanner = () => {
  const locale = useLocale();

  // SAFETY: i18n/request.ts loads our committed fr/en catalogs; both cookieConsent namespaces have the Translation consentModal/preferencesModal structure.
  const messages = useMessages() as {
    cookieConsent: CookieConsent.Translation;
  };

  useEffect(() => {
    // Mirror the `analytics` category onto Google Consent Mode + GA4. onConsent
    // fires on every load once consent exists (re-arms gtag for returning
    // visitors); onChange fires when the visitor edits their choice.
    const syncAnalytics = () => {
      if (CookieConsent.acceptedCategory('analytics')) {
        enableAnalytics();
      } else {
        disableAnalytics();
      }
    };

    CookieConsent.run({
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
          [locale]: messages.cookieConsent,
        },
      },
      onChange: syncAnalytics,
      onConsent: syncAnalytics,
    });
  }, [locale, messages]);

  return null;
};
