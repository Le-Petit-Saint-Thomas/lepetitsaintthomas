import { FC } from 'react';
import { Layout } from 'antd';
import { LPSTHeader } from './header';
import { LPSTFooter } from './footer';
import { LPSTContent } from './content';

type LPSTLayoutProps = {
  children: React.ReactNode;
};

export const LPSTLayout: FC<LPSTLayoutProps> = ({ children }) => {
  return (
    <Layout className="flex justify-center bg-white max-w-screen-lg m-auto">
      <LPSTHeader />
      <LPSTContent>{children}</LPSTContent>
      <LPSTFooter />
    </Layout>
  );
};
