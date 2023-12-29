import { NextPage } from 'next';
import { LPSTPDFViewer } from '../../components/pdfViewer';

export const Menu: NextPage = () => {
  return <LPSTPDFViewer pdf={'/pdf/cookingUniversity.pdf'} />;
};

export default Menu;
