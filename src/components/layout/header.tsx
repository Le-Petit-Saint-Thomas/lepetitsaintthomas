import { FC } from 'react';
import { useRouter } from 'next/router';
import { Col, Layout, Menu, Row } from 'antd';
import type { MenuProps } from 'antd';

type ItemType = NonNullable<MenuProps['items']>[number];
import { LPSTButton } from '../button/button';
import { LPSTImage } from '../image';
import { MenuOutlined } from '@ant-design/icons';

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
      label: 'Hébergement',
      onClick: () =>
        window.location.assign('https://www.leclosdupetitsaintthomas.com/'),
    },
    {
      key: 'menu',
      label: 'Menu',
      onClick: () => router.push('/menu'),
    },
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
      <Row className="pl-4">
        <Col xl={8} lg={8} md={12} sm={20} xs={21}>
          <LPSTImage
            className="mb-2 hover:cursor-pointer"
            src="/logos/logo-orange.svg"
            width={300}
            onClick={() => router.push('/')}
          ></LPSTImage>
        </Col>
        <Col xl={16} lg={16} md={12} sm={4} xs={3}>
          <Menu
            className="flex-1 min-w-0 items-center align-middle justify-between"
            mode="horizontal"
            overflowedIndicator={<MenuOutlined rev={undefined} />}
            items={items}
          />
        </Col>
      </Row>
    </Header>
  );
};
