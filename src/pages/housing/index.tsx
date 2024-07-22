import { NextPage } from 'next';
import { LCSTPDFViewer } from '../../components/pdfViewer';

export const Housing: NextPage = () => {
  return <LCSTPDFViewer pdf={'/pdf/takeaway.pdf'} />;
};

export default Housing;
