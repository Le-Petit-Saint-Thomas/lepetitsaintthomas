import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Press: NextPage = () => {
  return <LPSTPDFViewer pdf={'/pdf/cookingUniversity.pdf'} />;
};

export default Press;
