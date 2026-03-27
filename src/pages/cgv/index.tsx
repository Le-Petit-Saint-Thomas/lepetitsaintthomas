import { NextPage } from 'next';
import dynamic from 'next/dynamic';

const LCSTPDFViewer = dynamic(
  () => import('../../components/pdfViewer').then((mod) => mod.LCSTPDFViewer),
  { ssr: false },
);

export const CGV: NextPage = () => {
  return <LCSTPDFViewer pdf="/pdf/cgv.pdf" />;
};

export default CGV;
