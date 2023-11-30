import { useState } from 'react';
import { Col, Row } from 'antd';
import { NextPage } from 'next';
import { LPSTButton } from '../../components';
import { RestaurantReservationForm } from './RestaurantReservationForm';

type FormType = 'restaurant' | 'catering';

export const Catering: NextPage = () => {
  const [formType, setFormType] = useState<FormType>('restaurant');

  const handleFormTypeChange = (type: FormType) => {
    setFormType(type);
  };

  return (
    <div className="[&_*]:font-barlow">
      Catering
    </div>
  );
};

export default Catering;
