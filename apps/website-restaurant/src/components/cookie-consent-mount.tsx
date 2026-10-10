'use client';

import dynamic from 'next/dynamic';

// The DOM-only consent library and its styles load after the initial HTML.
// Analytics still loads exclusively from the visitor's consent callback.
const CookieConsent = dynamic(
  async () => {
    const consent = await import('./cookie-consent/cookie-consent');
    return consent.CookieConsent;
  },
  { ssr: false }
);

export const CookieConsentMount = () => <CookieConsent />;
