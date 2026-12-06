'use client';

import { useLocale } from 'next-intl';
import { useEffect } from 'react';

import { Link } from '@/i18n/navigation';

// Recovers from runtime errors thrown by the public (site) pages. Rendered
// inside the (site) layout (nav/footer) and the NextIntlClientProvider, so it
// is locale-aware. Must be a Client Component.
const COPY = {
  en: {
    body: 'We hit a problem loading this page. You can try again or go back to the homepage.',
    eyebrow: 'Error',
    home: 'Back to home',
    retry: 'Try again',
    title: 'Something went wrong',
  },
  fr: {
    body: "Un problème est survenu lors du chargement de cette page. Vous pouvez réessayer ou revenir à l'accueil.",
    eyebrow: 'Erreur',
    home: "Retour à l'accueil",
    retry: 'Réessayer',
    title: 'Une erreur est survenue',
  },
} as const;

const SiteError = ({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) => {
  const locale = useLocale();
  const t = COPY[locale === 'en' ? 'en' : 'fr'];

  useEffect(() => {
    // Surface the error for monitoring; replace with a reporter when one exists.
    console.error(error);
  }, [error]);

  return (
    <section className="bg-background flex min-h-[60svh] flex-col items-center justify-center gap-6 px-5 py-24 text-center">
      <p className="font-barlow text-primary text-xs font-semibold tracking-[0.18em] uppercase">
        {t.eyebrow}
      </p>
      <h1 className="text-foreground font-serif text-4xl italic md:text-5xl">
        {t.title}
      </h1>
      <p className="font-barlow text-foreground/70 max-w-prose text-[15px] leading-relaxed font-light">
        {t.body}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => reset()}
          className="border-primary bg-primary font-barlow hover:text-primary inline-flex items-center justify-center border px-7 py-3.5 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-colors duration-300 hover:bg-transparent"
        >
          {t.retry}
        </button>
        <Link
          href="/"
          className="border-primary font-barlow text-primary hover:bg-primary inline-flex items-center justify-center border px-7 py-3.5 text-xs font-semibold tracking-[0.18em] uppercase transition-colors duration-300 hover:text-white"
        >
          {t.home}
        </Link>
      </div>
    </section>
  );
};

export default SiteError;
