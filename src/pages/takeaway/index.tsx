import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Takeaway: NextPage = () => {
  return (
    <>
      <LPSTPDFViewer pdf={'/pdf/sv-takeaway.pdf'} />
      <LPSTPDFViewer pdf={'/pdf/takeaway.pdf'} />
    </>
  );
};

export default Takeaway;
