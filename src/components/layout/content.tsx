import { FC } from 'react';
import { Layout } from 'antd';

const { Content } = Layout;

type LPSTContentProps = {
  children: React.ReactNode;
};

export const LPSTContent: FC<LPSTContentProps> = ({ children }) => {
  return <Content className="px-12">{children}</Content>;
};
