'use client';

// Last-resort boundary for errors thrown in the root layout itself. It replaces
// the whole document, so it ships its own <html>/<body> and can't rely on the
// i18n provider — hence the bilingual static copy.
const GlobalError = ({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) => (
  <html lang="fr">
    <body
      style={{
        alignItems: 'center',
        background: '#ede9e4',
        color: '#170f0b',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'system-ui, sans-serif',
        gap: 16,
        justifyContent: 'center',
        minHeight: '100vh',
        padding: 16,
        textAlign: 'center',
      }}
    >
      <h1 style={{ fontSize: 28, margin: 0 }}>
        Une erreur est survenue · Something went wrong
      </h1>
      <p style={{ margin: 0, maxWidth: 480 }}>
        Veuillez réessayer. · Please try again.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        style={{
          background: 'none',
          border: 'none',
          color: 'inherit',
          cursor: 'pointer',
          fontWeight: 600,
          textDecoration: 'underline',
          textTransform: 'uppercase',
        }}
      >
        Réessayer · Try again
      </button>
    </body>
  </html>
);

export default GlobalError;
