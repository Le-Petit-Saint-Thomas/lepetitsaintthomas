import { FC, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { Layout, Menu, Modal } from 'antd';
import type { ItemType } from 'antd/lib/menu/hooks/useItems';
import { LPSTButton } from '../button/button';
import { LPSTImage } from '../image';
import { useWindowSize } from '../../hooks';

const { Header } = Layout;

export const LPSTHeader: FC = () => {
  const router = useRouter();
  const windowSize = useWindowSize();

  const items: ItemType[] = [
    {
      key: 'home',
      label: (
        <>
          {windowSize.width >= 960 ? (
            <LPSTImage
              className="mb-2 hover:cursor-pointer"
              src="/logos/logo-orange.svg"
              width={300}
              onClick={() => router.push('/')}
            ></LPSTImage>
          ) : (
            'Acceuil'
          )}
        </>
      ),
      onClick: () => router.push('/'),
    },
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
    // {
    //   key: 'housing',
    //   label: 'Les villas',
    //   onClick: () => router.push('/housing'),
    // },
    {
      key: 'booking',
      label: <LPSTButton>Réserver</LPSTButton>,
      onClick: () => router.push('/booking'),
    },
    {
      key: 'offer',
      label: <LPSTButton>Offrir</LPSTButton>,
      onClick: () => router.push('/offer'),
    },
  ];

  return (
    <Header>
      <Menu
        className="flex-1 min-w-0 items-center align-middle justify-between"
        mode="horizontal"
        items={items}
      />
    </Header>
  );
};
