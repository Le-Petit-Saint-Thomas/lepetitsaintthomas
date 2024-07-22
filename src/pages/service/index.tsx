import { NextPage } from 'next';
import { LCSTPDFViewer } from '../../components/pdfViewer';

export const Service: NextPage = () => {
  return <LCSTPDFViewer pdf={'/pdf/takeaway.pdf'} />;
};

export default Service;
