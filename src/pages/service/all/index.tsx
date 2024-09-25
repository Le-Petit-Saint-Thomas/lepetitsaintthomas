import { NextPage } from 'next';
import { LCSTPDFViewer } from '../../../components/pdfViewer';

export const All: NextPage = () => {
  return <LCSTPDFViewer pdf="/pdf/all-service.pdf" />;
};

export default All;
