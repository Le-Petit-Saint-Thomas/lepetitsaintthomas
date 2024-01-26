import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Takeaway: NextPage = () => {
  return <LPSTPDFViewer pdf={'/pdf/takeaway-novembre-2023.pdf'} />;
};

export default Takeaway;
