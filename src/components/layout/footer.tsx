import { FC } from 'react';
import { Layout } from 'antd';
import { LPSTDivider } from '../divider'

const { Footer } = Layout;

export const LPSTFooter: FC = () => {
  return (
    <Footer className='bg-[#404040]'>
      <LPSTDivider type="vertical" />

      <LPSTDivider type="vertical" />

      <LPSTDivider type="vertical" />
    </Footer>
  );
};
