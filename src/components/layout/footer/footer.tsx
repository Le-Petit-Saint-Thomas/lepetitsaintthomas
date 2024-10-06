import { FC } from 'react';
import { Layout } from 'antd';
import { LCSTFooterCredentials } from './credentials';
import { LCSTFooterTransit } from './transit';

const { Footer } = Layout;

export const LCSTFooter: FC = () => {
  return (
    <Footer>
      <LCSTFooterTransit />
      <LCSTFooterCredentials />
    </Footer>
  );
};
