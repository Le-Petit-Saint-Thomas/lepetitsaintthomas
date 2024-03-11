import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Housing: NextPage = () => {
  return <LPSTPDFViewer pdf={'/pdf/housing.pdf'} />;
};

export default Housing;
