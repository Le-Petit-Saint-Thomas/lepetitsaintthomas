"use client";

import { useEffect } from "react";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";

// Recovers from runtime errors thrown by the public (site) pages. Rendered
// inside the (site) layout (nav/footer) and the NextIntlClientProvider, so it
// is locale-aware. Must be a Client Component.
const COPY = {
  fr: {
    eyebrow: "Erreur",
    title: "Une erreur est survenue",
    body: "Un problème est survenu lors du chargement de cette page. Vous pouvez réessayer ou revenir à l'accueil.",
    retry: "Réessayer",
    home: "Retour à l'accueil",
  },
  en: {
    eyebrow: "Error",
    title: "Something went wrong",
    body: "We hit a problem loading this page. You can try again or go back to the homepage.",
    retry: "Try again",
    home: "Back to home",
  },
} as const;

export default function SiteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const locale = useLocale();
  const t = COPY[locale === "en" ? "en" : "fr"];

  useEffect(() => {
    // Surface the error for monitoring; replace with a reporter when one exists.
    console.error(error);
  }, [error]);

  return (
    <section className="flex min-h-[60svh] flex-col items-center justify-center gap-6 bg-background px-5 py-24 text-center">
      <p className="font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary">
        {t.eyebrow}
      </p>
      <h1 className="font-serif text-4xl italic text-foreground md:text-5xl">
        {t.title}
      </h1>
      <p className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/70">
        {t.body}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
        <button
          onClick={() => reset()}
          className="inline-flex items-center justify-center border border-primary bg-primary px-7 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
        >
          {t.retry}
        </button>
        <Link
          href="/"
          className="inline-flex items-center justify-center border border-primary px-7 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary transition-colors duration-300 hover:bg-primary hover:text-white"
        >
          {t.home}
        </Link>
      </div>
    </section>
  );
}
