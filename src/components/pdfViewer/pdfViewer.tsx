import { FC, useState } from 'react';
import { pdfjs, Document, Page } from 'react-pdf';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';

import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Spin } from 'antd';
import useResizeObserver from 'use-resize-observer';

pdfjs.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.js`;

const options = {
  cMapUrl: '/cmaps/',
  standardFontDataUrl: '/standard_fonts/',
};

type PDFFile = string | File | null;

type LPSTPDfViewerProps = {
  pdf: PDFFile;
};

export const LPSTPDFViewer: FC<LPSTPDfViewerProps> = (props) => {
  const { pdf } = props;

  const [numPages, setNumPages] = useState<number>();
  const { ref, width = 1 } = useResizeObserver<HTMLDivElement>();

  const onDocumentLoadSuccess = ({
    numPages: nextNumPages,
  }: PDFDocumentProxy): void => {
    setNumPages(nextNumPages);
  };

  return (
    <div className="header bg-primary p-5 text-white">
      <div className="flex flex-col items-center px-4">
        <div ref={ref} className="w-full max-w-screen-2xl">
          <Document
            className="flex flex-col items-center"
            file={pdf}
            loading={
              <Spin tip="Loading" />
            }
            onLoadSuccess={onDocumentLoadSuccess}
            options={options}
          >
            {Array.from(new Array(numPages), (el, index) => (
              <Page
                className="my-4 shadow-md"
                key={`page_${index + 1}`}
                pageNumber={index + 1}
                width={width}
              />
            ))}
          </Document>
        </div>
      </div>
    </div>
  );
};
