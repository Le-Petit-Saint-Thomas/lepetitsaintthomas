"use client";

// Client boundary around the legacy react-pdf viewer so it can be used from
// App Router server pages. Behaviour/styling unchanged.
import { LPSTPDFViewer } from "@/components/pdfViewer/pdfViewer";

export function PdfDocument({ pdf }: { pdf: string }) {
  return <LPSTPDFViewer pdf={pdf} />;
}
