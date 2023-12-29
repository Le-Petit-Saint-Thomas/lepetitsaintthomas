import { FC, useState } from 'react';
import { pdfjs, Document, Page } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';

import type { PDFDocumentProxy } from 'pdfjs-dist';

pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.js`;

const options = {
  cMapUrl: '/cmaps/',
  standardFontDataUrl: '/standard_fonts/',
};

const maxWidth = 800;

type PDFFile = string | File | null;

type LPSTPDfViewerProps = {
  pdf: PDFFile;
};

export const LPSTPDFViewer: FC<LPSTPDfViewerProps> = (props) => {
  const { pdf } = props;

  const [file, setFile] = useState<PDFFile>(pdf);
  const [numPages, setNumPages] = useState<number>();
  const [pageWidth, setPageWidth] = useState<number>(0);

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const { files } = event.target;

    if (files && files[0]) {
      setFile(files[0] || null);
    }
  }

  function onPageLoadSuccess() {
    setPageWidth(window.innerWidth);
  }

  function onDocumentLoadSuccess({
    numPages: nextNumPages,
  }: PDFDocumentProxy): void {
    setNumPages(nextNumPages);
  }

  return (
    <div className="header bg-primary p-5 text-white">
      <div className="flex flex-col items-center my-4 px-4">
        <div className="w-full max-w-screen-2xl my-4">
          <Document
            className="flex flex-col items-center"
            file={file}
            onLoadSuccess={onDocumentLoadSuccess}
            options={options}
          >
            {Array.from(new Array(numPages), (el, index) => (
              <Page
                className="my-4 shadow-md"
                key={`page_${index + 1}`}
                pageNumber={index + 1}
                onLoadSuccess={onPageLoadSuccess}
                width={Math.max(maxWidth)}
              />
            ))}
          </Document>
        </div>
      </div>
    </div>
  );
};
