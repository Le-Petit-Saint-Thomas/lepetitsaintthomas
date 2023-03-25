import { FC } from 'react';
import { useRouter } from 'next/router';
import { Layout, Menu } from 'antd';
import type { ItemType } from 'antd/lib/menu/hooks/useItems';

const { Header, Content, Footer } = Layout;

type LPSTLayoutProps = {
  children: React.ReactNode;
};

export const LPSTLayout: FC<LPSTLayoutProps> = ({ children }) => {
  const router = useRouter();

  const items: ItemType[] = [
    {
      key: 'about',
      label: 'À propos',
      onClick: () => router.push('/about'),
    },
    {
      key: 'wine',
      label: 'Bar à vin',
      onClick: () => router.push('/wine'),
    },
    {
      key: 'restaurant',
      label: 'Restaurant',
      onClick: () => router.push('/restaurant'),
    },
    {
      key: 'catering',
      label: 'A propos',
      onClick: () => router.push('/catering'),
    },
    {
      key: 'housing',
      label: 'Les villas',
      onClick: () => router.push('/housing'),
    },
    {
      key: 'contact',
      label: 'Contact',
      onClick: () => router.push('/contact'),
    },
  ];

  return (
    <Layout>
      <Header>
        <div className="logo" />
        <Menu
          mode="horizontal"
          items={items}
        />
      </Header>
      <Content style={{ padding: '0 50px' }}>{children}</Content>
      <Footer className="text-center">
        <div>toto</div>
      </Footer>
    </Layout>
  );
};
