import { FC } from 'react';
import { Col, Row } from 'antd';

export const LPSTFooterHours: FC = () => {
  return (
    <Col className='[&_*]:font-barlow' xs={24} lg={8}>
      <Row className="px-12 gap-4">
        <Col
          className="border-solid border-0  border-b-2 border-primary max-w-[30px]"
          xs={24}
        >
          <h3 className="font-semibold uppercase">Horaires</h3>
        </Col>
        <Col xs={24}>
          <span>
            <span className="font-semibold">Ouvert</span>
            <br />
            du <span className="font-semibold">mercredi au samedi:</span>
            <br />
            12h15 - 13h45 et 19h30 - 21h00
            <br />
            <br />
            <span className="font-semibold">Dimanche</span>: 12h15 - 13h45
          </span>
        </Col>
      </Row>
    </Col>
  );
};
