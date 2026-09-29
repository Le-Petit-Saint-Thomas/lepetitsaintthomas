"use client";

import type NextError from "next/error";

interface GlobalErrorProperties {
  readonly error: NextError & { digest?: string };
  readonly reset: () => void;
}

const GlobalError = ({ reset }: GlobalErrorProperties) => (
  <html lang="fr">
    <body>
      <main style={{ padding: 32, fontFamily: "system-ui" }}>
        <h1>Une erreur est survenue</h1>
        <button onClick={() => reset()} type="button">Réessayer</button>
      </main>
    </body>
  </html>
);

export default GlobalError;
