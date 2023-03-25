import { FC } from 'react';
import { useRouter } from 'next/router';
import { Layout, Menu } from 'antd';
import { ShoppingOutlined } from '@ant-design/icons';
import type { ItemType } from 'antd/lib/menu/hooks/useItems';
import { LPSTButton } from '../button/button';

const { Header } = Layout;

export const LPSTHeader: FC = () => {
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
      label: 'Traiteur',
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
    {
      key: 'booking',
      label: <LPSTButton>Réservation</LPSTButton>,
      onClick: () => router.push('/booking'),
    },
    {
      key: 'offer',
      label: <LPSTButton>Offrir</LPSTButton>,
      onClick: () => router.push('/offer'),
    },
    {
      key: 'shop',
      itemIcon: <ShoppingOutlined />,
      onClick: () => router.push('/shop'),
    },
  ];

  return (
    <Header className="sticky p-0 m-0">
      {/* TODO: Add logo */}
      <Menu mode="horizontal" items={items} />
    </Header>
  );
};
