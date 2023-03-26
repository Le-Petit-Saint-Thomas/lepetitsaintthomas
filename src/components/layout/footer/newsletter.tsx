import { FC } from 'react';
import { Col, Row } from 'antd';
import { LPSTButton } from '../../button';
import { TripadvisorIcon, FacebookIcon, InstagramIcon } from '../../icons';

export const LPSTFooterNewsletter: FC = () => {
  return (
    <Col
      className="border-white border-x border-y-0 border-solid"
      xs={24}
      lg={8}
    >
      <Row className="px-12 gap-4">
        <Col className="flex items-center gap-2" xs={24}>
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
        <Col xs={24}>
          <span className="[&>*]:font-barlow font-barlow">
            <span className="font-semibold">
              Le Petit Saint Thomas
              <br />
            </span>
            25 rue de Lattre de Tassigny
            <br />
            85710 La Garnache
            <br />
            <LPSTButton
              type="link"
              className="[&_span]:text-white  h-auto leading-tight p-0"
              href="tel:+330251490599"
            >
              02 51 49 05 99
            </LPSTButton>
          </span>
        </Col>
        <Col xs={24}>
          <LPSTButton
            type="link"
            className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
            href="mailto:contact@lepetitsaintthomas.com"
          >
            contact@lepetitsaintthomas.com
          </LPSTButton>
          <br />
          <LPSTButton
            type="link"
            className="[&_span]:first-letter:lowercase h-auto leading-tight p-0"
            href="mailto:reservationssaintthomas@gmail.com"
          >
            reservationssaintthomas@gmail.com
          </LPSTButton>
        </Col>
      </Row>
    </Col>
  );
};
