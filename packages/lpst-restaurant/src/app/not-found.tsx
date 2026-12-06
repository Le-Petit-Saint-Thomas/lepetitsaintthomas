import { getLocale } from 'next-intl/server';
import Link from 'next/link';

// Global 404. Catches unmatched routes and any notFound() that bubbles above the
// [locale] segment (e.g. an invalid locale). Rendered inside the root layout
// shell, so it has the fonts + .app-shell reset but no nav/footer. Copy is kept
// self-contained (no message-catalog lookup) so the fallback can never itself
// throw on a missing i18n context.
const COPY = {
  en: {
    body: "The page you are looking for doesn't exist or has been moved.",
    cta: 'Back to home',
    eyebrow: 'Error 404',
    title: 'Page not found',
  },
  fr: {
    body: "La page que vous recherchez n'existe pas ou a été déplacée.",
    cta: "Retour à l'accueil",
    eyebrow: 'Erreur 404',
    title: 'Page introuvable',
  },
} as const;

const NotFound = async () => {
  const locale = await getLocale();
  const t = COPY[locale === 'en' ? 'en' : 'fr'];
  // Plain next/link, not the next-intl <Link>: this fallback renders under the
  // root layout (no NextIntlClientProvider), so a locale-aware Link would throw
  // "No intl context found". Build the localized home href by hand — EN at /en.
  const home = locale === 'en' ? '/en' : '/';

  return (
    <main className="bg-background flex min-h-svh flex-col items-center justify-center gap-6 px-5 py-24 text-center">
      <p className="font-barlow text-primary text-xs font-semibold tracking-[0.18em] uppercase">
        {t.eyebrow}
      </p>
      <h1 className="text-foreground font-serif text-4xl italic md:text-5xl">
        {t.title}
      </h1>
      <p className="font-barlow text-foreground/70 max-w-prose text-[15px] leading-relaxed font-light">
        {t.body}
      </p>
      <Link
        href={home}
        className="border-primary bg-primary font-barlow hover:text-primary inline-flex items-center justify-center border px-7 py-3.5 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-colors duration-300 hover:bg-transparent"
      >
        {t.cta}
      </Link>
    </main>
  );
};

export default NotFound;
