import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Video: NextPage = () => {
  return (
    <>
      <h1 className="sr-only">Le Petit Saint Thomas en vidéo</h1>
      <LPSTPDFViewer pdf={'/pdf/cooking-university.pdf'} />
    </>
  );
};

export default Video;
