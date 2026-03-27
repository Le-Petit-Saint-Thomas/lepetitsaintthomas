import { NextPage } from 'next';
import dynamic from 'next/dynamic';

const LCSTPDFViewer = dynamic(
  () => import('../../components/pdfViewer').then((mod) => mod.LCSTPDFViewer),
  { ssr: false },
);

export const Contrat: NextPage = () => {
  return <LCSTPDFViewer pdf="/pdf/contrat.pdf" />;
};

export default Contrat;
