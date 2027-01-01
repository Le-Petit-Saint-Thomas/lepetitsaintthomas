import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { FC } from 'react';
import { useState } from 'react';

import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

import { pdfjs, Document, Page } from 'react-pdf';
import { useResizeObserver } from 'use-resize-observer';

// Lightweight Ant-free loading spinner (rust on cream), reserving viewport height to avoid CLS.
const Spinner = ({ label }: { readonly label: string }) => (
  <div className="flex min-h-[68svh] items-center justify-center">
    <output
      className="border-primary/25 border-t-primary block size-8 animate-spin rounded-full border-2"
      aria-label={label}
    />
  </div>
);

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/legacy/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const options = {
  cMapPacked: true,
  cMapUrl: '/cmaps/',
  standardFontDataUrl: '/standard_fonts/',
};

type PDFFile = string | File | null;

interface LPSTPDfViewerProps {
  readonly errorMessage: string;
  readonly loadingLabel?: string;
  readonly pdf: PDFFile;
}

export const LPSTPDFViewer: FC<LPSTPDfViewerProps> = ({
  errorMessage,
  loadingLabel = 'Chargement',
  pdf,
}) => {
  const [loaded, setLoaded] = useState<{
    readonly numPages: number;
    readonly pdf: PDFFile;
  } | null>(null);
  const { ref, width } = useResizeObserver<HTMLDivElement>();

  const onDocumentLoadSuccess = ({
    numPages: nextNumPages,
  }: PDFDocumentProxy): void => {
    setLoaded({ numPages: nextNumPages, pdf });
  };

  const numPages = loaded?.pdf === pdf ? loaded.numPages : 0;
  const pageWidth = width !== undefined && width > 0 ? Math.floor(width) : 0;

  const errorNode = (
    <p
      role="alert"
      className="font-barlow text-foreground py-4 text-center text-sm"
    >
      {errorMessage}
    </p>
  );

  const estimatedPageHeight =
    pageWidth > 0 ? Math.round(pageWidth * Math.SQRT2) : 0;

  return (
    <div className="bg-cream min-h-[68svh] px-4 py-12 sm:py-16">
      <div ref={ref} className="mx-auto w-full max-w-3xl">
        <Document
          className="flex flex-col items-center gap-8 sm:gap-10"
          error={errorNode}
          file={pdf}
          loading={<Spinner label={loadingLabel} />}
          noData={errorNode}
          onLoadSuccess={onDocumentLoadSuccess}
          options={options}
          suspense={false}
        >
          {pageWidth > 0
            ? Array.from({ length: numPages }, (el, index) => (
                <div
                  key={`page_${index + 1}`}
                  className="border-border w-full overflow-hidden border bg-white shadow-[0_2px_14px_-6px_rgba(43,38,34,0.1)]"
                  style={{ minHeight: `${estimatedPageHeight}px` }}
                >
                  <Page loading="" pageNumber={index + 1} width={pageWidth} />
                </div>
              ))
            : null}
        </Document>
      </div>
    </div>
  );
};
