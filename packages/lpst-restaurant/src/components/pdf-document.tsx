'use client';

import dynamic from 'next/dynamic';

// Client boundary around the legacy react-pdf viewer so it can be used from
// App Router server pages. react-pdf/pdfjs touch browser-only globals
// (DOMMatrix, the worker URL) and must never run on the server, so load it
// client-only with `ssr: false` — same pattern as VideoEmbed/react-player.
const LPSTPDFViewer = dynamic(
  async () => {
    const viewerModule = await import('@/components/pdf-viewer/pdf-viewer');

    return viewerModule.LPSTPDFViewer;
  },
  {
    loading: () => (
      <div className="bg-cream px-6 py-16 text-center">
        <output
          className="border-primary/25 border-t-primary mx-auto block size-8 animate-spin rounded-full border-2"
          aria-label="Chargement"
        />
      </div>
    ),
    ssr: false,
  }
);

export const PdfDocument = ({ pdf }: { pdf: string }) => (
  <LPSTPDFViewer pdf={pdf} />
);
