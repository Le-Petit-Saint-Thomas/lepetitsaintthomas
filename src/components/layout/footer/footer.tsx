import { FC } from 'react';
import { Layout, Row } from 'antd';
import { LPSTFooterLogo } from './logo';
import { LPSTFooterSocial } from './social';
import { LPSTFooterCredentials } from './credentials';
import { LPSTFooterNewsletter } from './newsletter';
import { LPSTFooterHours } from './hours';

const { Footer } = Layout;

export const LPSTFooter: FC = () => {
  return (
    <Footer>
      <LPSTFooterLogo />
      <Row className="bg-[#404040] py-4 gap-4 lg:pb-4 lg:gap-0">
        <LPSTFooterSocial />
        <LPSTFooterNewsletter />
        <LPSTFooterHours />
      </Row>
      <LPSTFooterCredentials />
    </Footer>
  );
};
