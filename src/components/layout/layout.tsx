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
    <Layout className="justify-center bg-white">
      <LPSTHeader />
      <LPSTContent>{children}</LPSTContent>
      <LPSTFooter />
    </Layout>
  );
};
