import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Menu: NextPage = () => {
  return (
    <>
      <LPSTPDFViewer pdf={'/pdf/motherdaymenu.pdf'} />
      <LPSTPDFViewer pdf={'/pdf/menu.pdf'} />
    </>
  );
};

export default Menu;
