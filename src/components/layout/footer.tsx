import { FC } from 'react';
import { Col, Layout, Row } from 'antd';
import { LPSTDivider } from '../divider';
import { LPSTButton } from '../button';
import { TripadvisorIcon, FacebookIcon, InstagramIcon } from '../icons';

const { Footer } = Layout;

export const LPSTFooter: FC = () => {
  return (
    <Footer>
      <Row className="bg-[#404040] py-4">
        <Col xs={{ span: 5, offset: 1 }} lg={{ span: 6, offset: 2 }}>
          <LPSTButton type="primary" shape="circle">
            <FacebookIcon />
          </LPSTButton>
          <LPSTButton type="primary" shape="circle">
            <InstagramIcon />
          </LPSTButton>
          <LPSTButton type="primary" shape="circle">
            <TripadvisorIcon />
          </LPSTButton>
        </Col>
        <LPSTDivider type="vertical" />
        <Col xs={{ span: 11, offset: 1 }} lg={{ span: 6, offset: 2 }}>
        </Col>
        <LPSTDivider type="vertical" />
        <Col xs={{ span: 5, offset: 1 }} lg={{ span: 6, offset: 2 }}>
        </Col>
      </Row>
      <section className="bg-black py-4"></section>
    </Footer>
  );
};
