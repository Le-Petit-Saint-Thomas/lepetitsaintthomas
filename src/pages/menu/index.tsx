import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { LPSTPDFViewer } from '../../components/pdfViewer';
import { Modal } from 'antd';

export const Menu: NextPage = () => {
  const router = useRouter();

  return <LPSTPDFViewer pdf={'/pdf/cookingUniversity.pdf'} />;
};

export default Menu;
