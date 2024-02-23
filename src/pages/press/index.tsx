import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Video: NextPage = () => {
  return <LPSTPDFViewer pdf={'/pdf/press.pdf'} />;
};

export default Video;
