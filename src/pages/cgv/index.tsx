import { NextPage } from 'next';
import { LCSTPDFViewer } from '../../components/pdfViewer';

export const CGV: NextPage = () => {
  return <LCSTPDFViewer pdf="/pdf/cgv.pdf" />;
};

export default CGV;
