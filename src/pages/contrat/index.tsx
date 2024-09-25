import { NextPage } from 'next';
import { LCSTPDFViewer } from '../../components/pdfViewer';

export const Contrat: NextPage = () => {
  return <LCSTPDFViewer pdf="/pdf/contrat.pdf" />;
};

export default Contrat;
