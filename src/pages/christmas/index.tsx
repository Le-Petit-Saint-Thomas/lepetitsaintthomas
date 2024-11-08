import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Menu: NextPage = () => {
  return (
    <>
      <LPSTPDFViewer pdf={'/pdf/menu-christmas.pdf'} />
      <LPSTPDFViewer pdf={'/pdf/menu-newyeareve.pdf'} />
      <LPSTPDFViewer pdf={'/pdf/takeaway-christmas.pdf'} />
    </>
  );
};

export default Menu;
