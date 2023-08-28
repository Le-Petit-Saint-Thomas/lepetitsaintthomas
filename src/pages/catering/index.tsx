import { Col, Row } from 'antd';
import { NextPage } from 'next';
import { LPSTButton } from '../../components';

export const Catering: NextPage = () => {
  return (
    <>
      <Row className="flex flex-col gap-4 text-center items-center justify-center bg-primary py-4 text-white">
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 32 }}>
            <Col span={24}>
              <h3 className='text-5xl'>Réservations & Devis</h3>
            </Col>
            <Col span={24}>
              <span>Sélectionnez le formulaire de votre choix :</span>
            </Col>
          </Row>
          <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 32 }}>
            <Col className='gutter-row' span={8}>
              <LPSTButton type='default' className="h-auto bg-transparent text-white">
                Réservé <br/>une table au restaurant
              </LPSTButton>
            </Col>
            <Col className='gutter-row' span={8}>
              <LPSTButton type='default' className="h-auto bg-transparent text-white">
                Réservé <br/>une table au bar à vins
              </LPSTButton>
            </Col>
            <Col className='gutter-row' span={8}>
              <LPSTButton type='default' className="h-auto bg-transparent text-white">
                Devis sur-mesure<br />Prestations Traiteur
              </LPSTButton>
            </Col>
          </Row>
          <Row>
            <Col>
              <span>Pour toutes autres demandes, contactez-nous <br/>
              au
                <LPSTButton
                  type="link"
                  className="hover:[&_span]:text-white [&_span]:text-white  h-auto leading-tight p-1"
                  href="tel:+330251490599"
                >
                  02 51 49 05 99
                </LPSTButton>
                ou par mail
                <LPSTButton
                type="link"
                className="hover:[&_span]:text-white [&_span]:text-white [&_span]:first-letter:lowercase h-auto leading-tight p-1"
                href="mailto:contact@lepetitsaintthomas.com"
                >
                  contact@lepetitsaintthomas.com
                </LPSTButton>
              </span>
            </Col>
          </Row>
      </Row>
    </>
  );
};

export default Catering;
