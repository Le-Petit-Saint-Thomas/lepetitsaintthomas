import { FC } from 'react';
import { Layout } from 'antd';
import { LCSTHeader } from './header';
import { LCSTFooter } from './footer';
import { LCSTContent } from './content';
import { LCSTModal } from '../modal';

export type LCSTLayoutProps = {
  children: React.ReactNode;
};

export const LCSTLayout: FC<LCSTLayoutProps> = ({ children }) => {
  return (
    <Layout className="flex justify-center bg-white max-w-screen-lg m-auto">
      <LCSTModal />
      <LCSTHeader />
      <LCSTContent>{children}</LCSTContent>
      <LCSTFooter />
    </Layout>
  );
};
