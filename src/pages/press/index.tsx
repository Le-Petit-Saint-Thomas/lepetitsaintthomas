import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Press: NextPage = () => {
  return (
    <>
      <h1 className="sr-only">Le Petit Saint Thomas dans la presse</h1>
      <LPSTPDFViewer pdf={'/pdf/press.pdf'} />
    </>
  );
};

export default Press;
