import { NextPage } from 'next';
import { useGoogleAuth } from '../../hooks';
import { Spin } from 'antd';
import { LPSTButton } from '../../components';
import { FC, useState } from 'react';
import axios from 'axios';

const GoogleSSO: FC = () => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { user, isLoading, isError } = useGoogleAuth();

  if (isError) return <div>failed to load</div>;
  if (isLoading) return <Spin size="large" />;

  return <div></div>;
};

export const Admin: NextPage = () => {
  const [shouldLogin, setShouldLogin] = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const handleLogin = () => {
    setShouldLogin(true);
  };

  return (
    <>
      <LPSTButton
        disabled={shouldLogin}
        onClick={() =>
          axios
            .get('http://localhost:4000/google/auth')
            .then((res) => res.data)
            .catch((err) => console.log(err))
        }
      >
        Login with Google
      </LPSTButton>
      {shouldLogin && <GoogleSSO />}
    </>
  );
};

export default Admin;
