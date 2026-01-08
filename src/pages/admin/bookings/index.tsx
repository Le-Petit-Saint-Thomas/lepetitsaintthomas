import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { Card, Typography, Space, Spin, Breadcrumb } from 'antd';
import { HomeOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { LPSTButton } from '../../../components';
import { useGoogleAuth } from '../../../hooks';
import { useEffect } from 'react';

const { Title } = Typography;

export const Bookings: NextPage = () => {
  const { isAuthenticated, isLoading } = useGoogleAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/admin');
    }
  }, [isAuthenticated, isLoading, router]);

  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '60vh',
        }}
      >
        <Spin size="large" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return null;
  }

  return (
    <div style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Breadcrumb
          items={[
            {
              href: '/admin',
              title: (
                <>
                  <HomeOutlined />
                  <span>Administration</span>
                </>
              ),
            },
            {
              title: 'Réservations',
            },
          ]}
        />
        <LPSTButton
          icon={<ArrowLeftOutlined />}
          onClick={() => router.push('/admin')}
        >
          Retour
        </LPSTButton>
        <Card>
          <Title level={2}>Gestion des Réservations</Title>
          {/* Add your bookings management content here */}
          <p>Contenu de la gestion des réservations à venir...</p>
        </Card>
      </Space>
    </div>
  );
};

export default Bookings;
