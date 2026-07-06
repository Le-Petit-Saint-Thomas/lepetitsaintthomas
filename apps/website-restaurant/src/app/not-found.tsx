import Link from "next/link";
import { getLocale } from "next-intl/server";

// Global 404. Catches unmatched routes and any notFound() that bubbles above the
// [locale] segment (e.g. an invalid locale). Rendered inside the root layout
// shell, so it has the fonts + .app-shell reset but no nav/footer. Copy is kept
// self-contained (no message-catalog lookup) so the fallback can never itself
// throw on a missing i18n context.
const COPY = {
  fr: {
    eyebrow: "Erreur 404",
    title: "Page introuvable",
    body: "La page que vous recherchez n'existe pas ou a été déplacée.",
    cta: "Retour à l'accueil",
  },
  en: {
    eyebrow: "Error 404",
    title: "Page not found",
    body: "The page you are looking for doesn't exist or has been moved.",
    cta: "Back to home",
  },
} as const;

export default async function NotFound() {
  const locale = await getLocale();
  const t = COPY[locale === "en" ? "en" : "fr"];
  // Plain next/link, not the next-intl <Link>: this fallback renders under the
  // root layout (no NextIntlClientProvider), so a locale-aware Link would throw
  // "No intl context found". Build the localized home href by hand — EN at /en.
  const home = locale === "en" ? "/en" : "/";

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-5 py-24 text-center">
      <p className="font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary">
        {t.eyebrow}
      </p>
      <h1 className="font-serif text-4xl italic text-foreground md:text-5xl">
        {t.title}
      </h1>
      <p className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/70">
        {t.body}
      </p>
      <Link
        href={home}
        className="inline-flex items-center justify-center border border-primary bg-primary px-7 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
      >
        {t.cta}
      </Link>
    </main>
  );
}
