import { useState } from 'react';
import { Col, Row } from 'antd';
import { NextPage } from 'next';
import { LPSTButton } from '../../components';
import { RestaurantReservationForm } from './RestaurantReservationForm';
import { CateringReservationForm } from './CateringReservationForm';
import { useRouter } from 'next/router';

type FormType = 'restaurant' | 'catering';

export const Booking: NextPage = () => {
  const router = useRouter();

  const { type } = router.query;

  const [formType, setFormType] = useState<FormType>(type as FormType ?? 'restaurant');

  const handleFormTypeChange = (type: FormType) => {
    setFormType(type);
  };

  return (
    <div className="[&_*]:font-barlow">
      <Row className="flex flex-col gap-4 text-center items-center justify-center bg-primary py-4 text-white">
        <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 32 }}>
          <Col span={24}>
            <h3 className="text-5xl lg:text-7xl mb-0 !font-goudy">Réservations & Devis</h3>
          </Col>
          <Col span={24}>
            <span>Sélectionnez le formulaire de votre choix :</span>
          </Col>
        </Row>
        <Row gutter={[{ xs: 8, sm: 16, md: 24, lg: 32 }, {xs: 8}]}>
          <Col className="gutter-row" lg={12} xs={24}>
            <LPSTButton
              type="default"
              className={`bg-transparent border-white text-white hover:bg-white hover:border-transparent hover:text-primary h-auto`}
              onClick={() => handleFormTypeChange('restaurant')}
            >
              Réserver <br />
              <span className="!lowercase">une table au restaurant</span>
            </LPSTButton>
          </Col>
          <Col className="gutter-row" lg={12} xs={24}>
            <LPSTButton
              type="default"
              className="bg-transparent border-white text-white hover:bg-white hover:border-transparent hover:text-primary h-auto"
              onClick={() => handleFormTypeChange('catering')}
            >
              Devis sur-mesure
              <br />
              <span className="!lowercase">prestations traiteur</span>
            </LPSTButton>
          </Col>
        </Row>
        <Row>
          <Col>
            <span>
              Pour toutes autres demandes, contactez-nous <br />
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
                href="mailto:reservationssaintthomas@gmail.com
                "
              >
                reservationssaintthomas@gmail.com
              </LPSTButton>
            </span>
          </Col>
        </Row>
      </Row>
      {formType === 'restaurant' && <RestaurantReservationForm />}
      {formType === 'catering' && <CateringReservationForm />}
    </div>
  );
};

export default Booking;
