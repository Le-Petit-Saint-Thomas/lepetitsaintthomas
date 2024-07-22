import { FC } from 'react';
import { useRouter } from 'next/router';
import { Col, Layout, Menu, Row } from 'antd';
import type { ItemType } from 'antd/lib/menu/hooks/useItems';
import { LCSTImage } from '../image';
import { MenuOutlined } from '@ant-design/icons';

const { Header } = Layout;

export const LCSTHeader: FC = () => {
  const router = useRouter();

  const items: ItemType[] = [
    {
      key: 'housing',
      label: 'Hébergement',
      onClick: () => router.push('/housing'),
    },
    {
      key: 'privatisation',
      label: 'Privatisation',
      onClick: () => router.push('/privatisation'),
    },
    {
      key: 'service',
      label: 'Service',
      onClick: () => router.push('/service'),
    },
    {
      key: 'gallery',
      label: 'Galerie',
      onClick: () => router.push('/gallery'),
    },
    {
      key: 'contact',
      label: 'Contact & Tarifs',
      onClick: () => router.push('/contact'),
    },
  ];

  return (
    <Header>
      <Row className="pl-4">
        <Col xl={8} lg={8} md={12} sm={20} xs={21}>
          <LCSTImage
            className="mb-2 hover:cursor-pointer"
            src="/logos/logo-orange.svg"
            width={300}
            onClick={() => router.push('/')}
          ></LCSTImage>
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
