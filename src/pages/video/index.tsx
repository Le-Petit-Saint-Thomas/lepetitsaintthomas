import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Press: NextPage = () => {
  return <LPSTPDFViewer pdf={'/pdf/cooking-university.pdf'} />;
};

export default Press;
