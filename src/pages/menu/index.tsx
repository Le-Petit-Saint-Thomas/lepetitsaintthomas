import { NextPage } from 'next';
import { Spin } from 'antd';
import { LPSTPDFViewer } from '../../components/pdfViewer';
import { usePublicMenus } from '../../hooks/menu';
import { MenuType } from '../../types/menu';

// Display order: special menus first, then regular menu
// Takeaway is excluded (has its own page)
const MENU_DISPLAY_ORDER: MenuType[] = [
  'valentine_day',
  'christmas',
  'new_year_eve',
  'menu',
];

export const Menu: NextPage = () => {
  const { menus, isLoading, isError } = usePublicMenus();

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
        <Spin size="large" />
      </div>
    );
  }

  if (isError) {
    return (
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <p>Une erreur est survenue lors du chargement des menus.</p>
      </div>
    );
  }

  // Filter out takeaway and sort by display order
  const sortedMenus = MENU_DISPLAY_ORDER
    .map((type) => menus.find((m) => m.type === type))
    .filter((m) => m && m.pdfUrl);

  if (sortedMenus.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '40px' }}>
        <p>Aucun menu disponible pour le moment.</p>
      </div>
    );
  }

  return (
    <>
      <h1 className="sr-only">La carte du restaurant Le Petit Saint Thomas</h1>
      {sortedMenus.map((menu) => (
        <LPSTPDFViewer key={menu!.type} pdf={menu!.pdfUrl!} />
      ))}
    </>
  );
};

export default Menu;