import { FC } from 'react';
import Link from 'next/link';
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

  // Internal navigation uses next/link so the links are crawlable (real <a>
  // hrefs) and prefetched. The two CTAs stay as buttons (router.push) to keep
  // their styling and avoid nesting a <button> inside an <a>.
  const items: ItemType[] = [
    {
      key: 'about',
      label: <Link href="/about">À propos</Link>,
    },
    {
      key: 'restaurant',
      label: <Link href="/restaurant">Restaurant</Link>,
    },
    {
      key: 'catering',
      label: <Link href="/catering">Traiteur</Link>,
    },
    {
      key: 'housing',
      label: (
        <a
          href="https://www.leclosdupetitsaintthomas.com/"
          rel="noopener noreferrer"
        >
          Hébergement
        </a>
      ),
    },
    {
      key: 'menu',
      label: <Link href="/menu">Menu</Link>,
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
          <Link href="/" aria-label="Accueil">
            <LPSTImage
              className="mb-2 hover:cursor-pointer"
              src="/logos/logo-orange.svg"
              width={300}
              alt=""
            ></LPSTImage>
          </Link>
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
