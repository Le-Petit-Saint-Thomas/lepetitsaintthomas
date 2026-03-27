import { NextPage } from 'next';
import dynamic from 'next/dynamic';

const LCSTPDFViewer = dynamic(
  () => import('../../../components/pdfViewer').then((mod) => mod.LCSTPDFViewer),
  { ssr: false },
);

export const All: NextPage = () => {
  return <LCSTPDFViewer pdf="/pdf/all-service.pdf" />;
};

export default All;
