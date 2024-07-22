import { NextPage } from 'next';
import { LCSTPDFViewer } from '../../components/pdfViewer';

export const Privatisation: NextPage = () => {
  return <LCSTPDFViewer pdf={'/pdf/takeaway.pdf'} />;
};

export default Privatisation;
