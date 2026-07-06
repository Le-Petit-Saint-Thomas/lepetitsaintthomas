"use client";

import dynamic from "next/dynamic";

// Client boundary around the legacy react-pdf viewer so it can be used from
// App Router server pages. react-pdf/pdfjs touch browser-only globals
// (DOMMatrix, the worker URL) and must never run on the server, so load it
// client-only with `ssr: false` — same pattern as VideoEmbed/react-player.
const LPSTPDFViewer = dynamic(
  () => import("@/components/pdfViewer/pdfViewer").then((m) => m.LPSTPDFViewer),
  {
    ssr: false,
    loading: () => (
      <div className="bg-cream px-6 py-16 text-center">
        <div
          className="mx-auto size-8 animate-spin rounded-full border-2 border-primary/25 border-t-primary"
          role="status"
          aria-label="Chargement"
        />
      </div>
    ),
  },
);

export function PdfDocument({ pdf }: { pdf: string }) {
  return <LPSTPDFViewer pdf={pdf} />;
}
