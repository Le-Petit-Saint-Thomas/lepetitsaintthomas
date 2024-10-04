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
      label: 'Hébergements',
      onClick: () => router.push('/housing'),
    },
    {
      key: 'privatisation',
      label: 'Privatisation',
      onClick: () => router.push('/privatisation'),
    },
    {
      key: 'service',
      label: 'Services',
      onClick: () => router.push('/service'),
    },
    {
      key: 'gallery',
      label: 'Galerie',
      onClick: () => router.push('/gallery'),
    },
    {
      key: 'contact',
      label: 'Contact | Tarifs',
      onClick: () => router.push('/contact'),
    },
  ];

  return (
    <Header className="bg-primary">
      <Row className="pl-0 bg-primary">
        <Col xl={8} lg={8} md={12} sm={20} xs={21}>
          <LCSTImage
            className="hover:cursor-pointer p-2 pl-6"
            src="/logos/logo-white.svg"
            width={120}
            onClick={() => router.push('/')}
          ></LCSTImage>
        </Col>
        <Col xl={16} lg={16} md={12} sm={4} xs={3}>
          <Menu
            className="flex-1 min-w-0 items-center align-middle justify-between uppercase bg-primary"
            mode="horizontal"
            overflowedIndicator={
              <MenuOutlined className="text-white" rev={undefined} />
            }
            items={items}
          />
        </Col>
      </Row>
    </Header>
  );
};
