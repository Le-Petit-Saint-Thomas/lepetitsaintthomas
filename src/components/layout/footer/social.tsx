import { FC } from 'react';
import { Col, Row } from 'antd';
import { LPSTButton } from '../../button';
import { TripadvisorIcon, FacebookIcon, InstagramIcon } from '../../icons';

export const LPSTFooterSocial: FC = () => {
  return (
    <Col className="[&_*]:font-barlow" xs={24} lg={8}>
      <Row className="px-12 lg:px-24 gap-4">
        <Col className="flex items-center gap-2" xs={24}>
          <LPSTButton
            type="primary"
            shape="circle"
            href="https://www.facebook.com/LePetitSaintThomas/"
            target="_blank"
          >
            <FacebookIcon />
          </LPSTButton>
          <LPSTButton
            type="primary"
            shape="circle"
            href="https://www.instagram.com/lepetitsaintthomas/"
            target="_blank"
          >
            <InstagramIcon />
          </LPSTButton>
          <LPSTButton
            type="primary"
            shape="circle"
            href="https://www.tripadvisor.fr/Restaurant_Review-g2260917-d2232696-Reviews-Le_petit_Saint_Thomas-La_Garnache_Vendee_Pays_de_la_Loire.html"
            target="_blank"
          >
            <TripadvisorIcon />
          </LPSTButton>
        </Col>
        <Col xs={24}>
          <span>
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
              className="[&_span]:text-white h-auto leading-tight p-0"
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
