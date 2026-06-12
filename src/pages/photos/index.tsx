import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Photos: NextPage = () => {
  return (
    <>
      <h1 className="sr-only">Galerie photos du Petit Saint Thomas</h1>
      <LPSTPDFViewer pdf={'/pdf/photos.pdf'} />
    </>
  );
};

export default Photos;
