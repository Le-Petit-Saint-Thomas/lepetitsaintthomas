import { FC } from 'react';
import { Layout } from 'antd';

const { Content } = Layout;

type LCSTContentProps = {
  children: React.ReactNode;
};

export const LCSTContent: FC<LCSTContentProps> = ({ children }) => {
  return <Content>{children}</Content>;
};
