'use client';

import { useLocale } from 'next-intl';
import { useEffect } from 'react';

// Keeps <html lang> in sync with the active locale. The root layout stamps the
// correct `lang` server-side on first render, but a next-intl client-side locale
// switch (router.replace with a new locale) does not re-render the root layout,
// so the attribute would otherwise stay stale until a full reload. Renders
// nothing; must sit inside the NextIntlClientProvider so useLocale() resolves.
export const HtmlLangSync = () => {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
};
