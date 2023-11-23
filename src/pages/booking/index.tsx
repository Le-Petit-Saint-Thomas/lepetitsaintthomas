import { Row, Col } from 'antd';
import { NextPage } from 'next';
import { LPSTButton } from '../../components';

export const Booking: NextPage = () => {
  return (
    <Row className="[&_*]:font-barlow bg-primary text-white justify-center p-12 gap-4">
      <Col span={24} offset={6}>
        <h1 className="text-7xl mb-0 !font-goudy">Réservation & Devis</h1>
      </Col>
      <Col span={24} offset={6}>
        <span className="text-base">
          Selectionnez le formulaire de votre choix :
        </span>
      </Col>
      <Col span={24} offset={6}>
        <Row className="gap-4">
          <LPSTButton
            type="default"
            className="bg-transparent border-white text-white hover:bg-white hover:border-transparent hover:text-primary h-auto !border-2"
          >
            Réserver
            <br />
            <span className="!lowercase">une table au restaurant</span>
          </LPSTButton>
          <LPSTButton
            type="default"
            className="bg-transparent border-white text-white hover:bg-white hover:border-transparent hover:text-primary h-auto !border-2"
          >
            Réserver
            <br />
            <span className="!lowercase">une table au bar à vin</span>
          </LPSTButton>
          <LPSTButton
            type="default"
            className="bg-transparent border-white text-white hover:bg-white hover:border-transparent hover:text-primary h-auto !border-2"
          >
            Devis sur-mesure
            <br />
            <span className="!lowercase">préstations traiteur</span>
          </LPSTButton>
        </Row>
      </Col>
      <Col span={24} offset={6}>
        <span className="text-sm">
          Pour toutes autres demandes, contactez-nous au
          <br />
          <LPSTButton
            type="link"
            className="[&_span]:text-white hover:[&_span]:text-white h-auto leading-tight font-semibold p-0 pr-1"
            href="tel:+330251490599"
          >
            02 51 49 05 99
          </LPSTButton>
          ou par mail à
          <LPSTButton
            type="link"
            className="[&_span]:first-letter:lowercase [&_span]:text-white hover:[&_span]:text-white h-auto font-semibold p-0 pl-1"
            href="mailto:contact@lepetitsaintthomas.com"
          >
            contact@lepetitsaintthomas.com
          </LPSTButton>
        </span>
      </Col>
    </Row>
  );
};

export default Booking;
