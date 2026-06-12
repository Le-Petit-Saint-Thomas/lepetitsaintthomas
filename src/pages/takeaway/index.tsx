import { NextPage } from 'next';
import { Spin } from 'antd';
import { LPSTPDFViewer } from '../../components/pdfViewer';
import { usePublicMenu } from '../../hooks/menu';

export const Takeaway: NextPage = () => {
  const { menu, isLoading, isError } = usePublicMenu('takeaway');

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (isError || !menu || !menu.pdfUrl) {
    return (
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <p>Le menu à emporter n&apos;est pas disponible pour le moment.</p>
      </div>
    );
  }

  return (
    <>
      <h1 className="sr-only">La vente à emporter du Petit Saint Thomas</h1>
      <LPSTPDFViewer pdf={menu.pdfUrl} />
    </>
  );
};

export default Takeaway;