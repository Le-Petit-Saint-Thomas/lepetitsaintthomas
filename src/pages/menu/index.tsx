import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Menu: NextPage = () => {
  return <LPSTPDFViewer pdf={'/pdf/menu-novembre-2023.pdf'} />;
};

export default Menu;
