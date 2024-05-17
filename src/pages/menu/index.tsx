import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Menu: NextPage = () => {
  return (
    <>
      <LPSTPDFViewer pdf={'/pdf/menu-fete-mere.pdf'} />
      <LPSTPDFViewer pdf={'/pdf/menu.pdf'} />
    </>
  );
};

export default Menu;
