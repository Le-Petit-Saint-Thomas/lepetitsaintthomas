'use client';

// Last-resort boundary for errors thrown in the root layout itself. It REPLACES
// the root layout, so it must render its own <html>/<body>; the body keeps the
// `app-shell` class (the Tailwind reset is scoped to it — preflight is omitted)
// and globals.css is imported explicitly so brand tokens/fonts are available.
// It sits outside the i18n provider, hence the bilingual hard-coded copy.
import './globals.css';

const GlobalError = ({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) => (
  <html lang="fr">
    <body
      className="app-shell"
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      <main className="bg-background flex min-h-svh flex-col items-center justify-center gap-6 px-5 py-24 text-center">
        <p className="font-barlow text-primary text-xs font-semibold tracking-[0.18em] uppercase">
          Erreur
        </p>
        <h1 className="text-foreground font-serif text-3xl italic md:text-4xl">
          Une erreur est survenue
        </h1>
        <p className="font-barlow text-foreground/70 max-w-prose text-[15px] leading-relaxed font-light">
          Une erreur inattendue s&apos;est produite. Veuillez réessayer.
          <br />
          <span className="text-foreground/50">
            An unexpected error occurred. Please try again.
          </span>
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="border-primary bg-primary font-barlow hover:text-primary inline-flex items-center justify-center border px-7 py-3.5 text-xs font-semibold tracking-[0.18em] text-white uppercase transition-colors duration-300 hover:bg-transparent"
        >
          Réessayer / Retry
        </button>
      </main>
    </body>
  </html>
);

export default GlobalError;
