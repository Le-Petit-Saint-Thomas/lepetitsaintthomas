import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Cgv: NextPage = () => {
  return (
    <>
      <h1 className="sr-only">Conditions générales de vente</h1>
      <LPSTPDFViewer pdf={'/pdf/cgv.pdf'} />
    </>
  );
};

export default Cgv;
