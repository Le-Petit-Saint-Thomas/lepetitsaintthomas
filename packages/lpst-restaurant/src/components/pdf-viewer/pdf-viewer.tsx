import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { FC } from 'react';
import { useState } from 'react';

import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

import { pdfjs, Document, Page } from 'react-pdf';
import { useResizeObserver } from 'use-resize-observer';

// Lightweight Ant-free loading spinner (rust on cream).
const Spinner = ({ label }: { readonly label: string }) => (
  <output
    className="border-primary/25 border-t-primary my-8 block size-8 animate-spin rounded-full border-2"
    aria-label={label}
  />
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
  const [numPages, setNumPages] = useState<number>();
  const { ref, width = 1 } = useResizeObserver<HTMLDivElement>();

  const onDocumentLoadSuccess = ({
    numPages: nextNumPages,
  }: PDFDocumentProxy): void => {
    setNumPages(nextNumPages);
  };

  const errorNode = (
    <p
      role="alert"
      className="font-barlow text-foreground py-4 text-center text-sm"
    >
      {errorMessage}
    </p>
  );

  return (
    <div className="bg-cream px-4 py-12 sm:py-16">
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
          {Array.from({ length: numPages ?? 0 }, (el, index) => (
            <Page
              className="border-border w-full overflow-hidden border shadow-[0_2px_14px_-6px_rgba(43,38,34,0.1)]"
              key={`page_${index + 1}`}
              pageNumber={index + 1}
              width={width}
            />
          ))}
        </Document>
      </div>
    </div>
  );
};
