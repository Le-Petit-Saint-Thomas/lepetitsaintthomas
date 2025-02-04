import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Menu: NextPage = () => {
  return (
    <>
      <LPSTPDFViewer pdf={'/pdf/sv-menu.pdf'} />
      <LPSTPDFViewer pdf={'/pdf/sv-takeway.pdf'} />
    </>
  );
};

export default Menu;
