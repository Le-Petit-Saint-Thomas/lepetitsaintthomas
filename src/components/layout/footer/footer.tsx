import { FC } from 'react';
import { Layout } from 'antd';
import { LCSTFooterCredentials } from './credentials';

const { Footer } = Layout;

export const LCSTFooter: FC = () => {
  return (
    <Footer>
      <LCSTFooterCredentials />
    </Footer>
  );
};
