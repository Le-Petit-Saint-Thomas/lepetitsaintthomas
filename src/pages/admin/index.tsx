import { NextPage } from 'next';
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { Spin, Card, Avatar, Typography, Space, message } from 'antd';
import { GoogleOutlined, LogoutOutlined, UserOutlined } from '@ant-design/icons';
import { LPSTButton } from '../../components';
import { useGoogleAuth } from '../../hooks';

const { Title, Text } = Typography;

export const Admin: NextPage = () => {
  const { user, isAuthenticated, isLoading, login, logout } = useGoogleAuth();
  const router = useRouter();

  // Check for error query parameter (from failed OAuth)
  useEffect(() => {
    const { error } = router.query;
    if (error === 'auth_failed') {
      message.error(
        'Authentification échouée. Seules les adresses email @lepetitsaintthomas.com sont autorisées.',
      );
      // Clear the error from URL
      router.replace('/admin', undefined, { shallow: true });
    }
  }, [router.query, router]);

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

  // If authenticated, show dashboard with navigation
  if (isAuthenticated && user) {
    return (
      <div style={{ padding: '24px', maxWidth: '1200px', margin: '0 auto' }}>
        <Card>
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '16px',
              }}
            >
              <Space>
                <Avatar
                  size={64}
                  src={user.picture}
                  icon={<UserOutlined />}
                />
                <div>
                  <Title level={4} style={{ margin: 0 }}>
                    {user.displayName}
                  </Title>
                  <Text type="secondary">{user.email}</Text>
                </div>
              </Space>
              <LPSTButton onClick={logout} icon={<LogoutOutlined />}>
                Déconnexion
              </LPSTButton>
            </div>

            <Title level={3}>Tableau de bord - Administration</Title>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                gap: '16px',
              }}
            >
              <Card
                hoverable
                onClick={() => router.push('/admin/menus')}
                style={{ textAlign: 'center' }}
              >
                <Title level={4}>Menus</Title>
                <Text>Gérer les menus</Text>
              </Card>
              <Card
                hoverable
                onClick={() => router.push('/admin/announcement')}
                style={{ textAlign: 'center' }}
              >
                <Title level={4}>Popup</Title>
                <Text>Gérer la popup</Text>
              </Card>
              <Card
                hoverable
                onClick={() => router.push('/admin/bookings')}
                style={{ textAlign: 'center' }}
              >
                <Title level={4}>Réservations</Title>
                <Text>Voir les réservations</Text>
              </Card>
            </div>
          </Space>
        </Card>
      </div>
    );
  }

  // Show login page
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '60vh',
        padding: '24px',
      }}
    >
      <Card style={{ maxWidth: '400px', width: '100%', textAlign: 'center' }}>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <Title level={2}>Administration</Title>
          <Text>
            Connectez-vous avec votre compte Google @lepetitsaintthomas.com pour
            accéder au panneau d&apos;administration.
          </Text>
          <LPSTButton
            onClick={login}
            icon={<GoogleOutlined />}
            style={{ width: '100%' }}
          >
            Se connecter avec Google
          </LPSTButton>
        </Space>
      </Card>
    </div>
  );
};

export default Admin;
