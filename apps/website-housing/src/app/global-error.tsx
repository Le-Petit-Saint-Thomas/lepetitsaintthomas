"use client";

// Last-resort boundary for errors thrown in the root layout itself. It replaces
// the whole document, so it ships its own <html>/<body> and can't rely on the
// i18n provider — hence the bilingual static copy.
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr">
      <body
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 16,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#ede9e4",
          color: "#170f0b",
        }}
      >
        <h1 style={{ fontSize: 28, margin: 0 }}>
          Une erreur est survenue · Something went wrong
        </h1>
        <p style={{ maxWidth: 480, margin: 0 }}>
          Veuillez réessayer. · Please try again.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            cursor: "pointer",
            border: "none",
            background: "none",
            textTransform: "uppercase",
            fontWeight: 600,
            textDecoration: "underline",
            color: "inherit",
          }}
        >
          Réessayer · Try again
        </button>
      </body>
    </html>
  );
}
