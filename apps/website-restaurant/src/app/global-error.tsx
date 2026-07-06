"use client";

// Last-resort boundary for errors thrown in the root layout itself. It REPLACES
// the root layout, so it must render its own <html>/<body>; the body keeps the
// `app-shell` class (the Tailwind reset is scoped to it — preflight is omitted)
// and globals.css is imported explicitly so brand tokens/fonts are available.
// It sits outside the i18n provider, hence the bilingual hard-coded copy.
import "./globals.css";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body
        className="app-shell"
        style={{ WebkitTapHighlightColor: "transparent" }}
      >
        <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-5 py-24 text-center">
          <p className="font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Erreur
          </p>
          <h1 className="font-serif text-3xl italic text-foreground md:text-4xl">
            Une erreur est survenue
          </h1>
          <p className="max-w-prose font-barlow text-[15px] font-light leading-relaxed text-foreground/70">
            Une erreur inattendue s&apos;est produite. Veuillez réessayer.
            <br />
            <span className="text-foreground/50">
              An unexpected error occurred. Please try again.
            </span>
          </p>
          <button
            onClick={() => reset()}
            className="inline-flex items-center justify-center border border-primary bg-primary px-7 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
          >
            Réessayer / Retry
          </button>
        </main>
      </body>
    </html>
  );
}
