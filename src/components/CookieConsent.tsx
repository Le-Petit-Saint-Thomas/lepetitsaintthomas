"use client";

import { useEffect } from "react";
import { useLocale, useMessages } from "next-intl";
import * as CookieConsent from "vanilla-cookieconsent";
import "vanilla-cookieconsent/dist/cookieconsent.css";
import "./cookie-consent.css";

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
export function CookieConsentBanner() {
  const locale = useLocale();
  const messages = useMessages() as {
    cookieConsent: CookieConsent.Translation;
  };

  useEffect(() => {
    CookieConsent.run({
      guiOptions: {
        consentModal: {
          layout: "box wide",
          position: "bottom left",
          equalWeightButtons: true,
          flipButtons: false,
        },
        preferencesModal: {
          layout: "box",
          position: "right",
          equalWeightButtons: true,
          flipButtons: false,
        },
      },
      categories: {
        necessary: { enabled: true, readOnly: true },
        analytics: {},
      },
      language: {
        default: locale,
        translations: {
          [locale]: messages.cookieConsent,
        },
      },
    });
  }, [locale, messages]);

  return null;
}
