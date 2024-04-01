import { FC } from 'react';
import { Layout } from 'antd';
import { LPSTHeader } from './header';
import { LPSTFooter } from './footer';
import { LPSTContent } from './content';
import { LPSTModal } from '../modal';

export type LPSTLayoutProps = {
  children: React.ReactNode;
};

export const LPSTLayout: FC<LPSTLayoutProps> = ({ children }) => {
  return (
    <Layout className="flex justify-center bg-white max-w-screen-lg m-auto">
      <LPSTModal />
      <LPSTHeader />
      <LPSTContent>{children}</LPSTContent>
      <LPSTFooter />
    </Layout>
  );
};
