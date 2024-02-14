import {
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Row,
  TimePicker,
} from 'antd';
import { FC } from 'react';
import { LPSTButton } from '../../components';

export const LPSTRestaurantReservationForm: FC = () => {
  const [form] = Form.useForm();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onFinish = (values: any) => {
    // Call HTTP endpoint to send the mail with the form values and save them in a database
    console.log(values);
  };

  return (
    <div className="bg-booking-restaurant-form bg-center bg-cover lg:py-24">
      <Card
        className="[&_*]:rounded-none rounded-none bg-white bg-opacity-80 lg:mx-24"
        title={
          <div className="flex justify-center items-center">
            <span className=" text-primary uppercase font-medium">
              Réserver une table au restaurant
            </span>
          </div>
        }
      >
        <div className="flex justify-center items-center">
          <span className="font-medium mb-6 text-center lg:mb-0">
            Votre réservation ne sera confirmée que lorsque vous aurez eu un
            retour de notre part.
          </span>
        </div>
        <Form form={form} layout="vertical" name="catering" onFinish={onFinish}>
          <Row gutter={24} className="lg:px-24 lg:py-12">
            <Col span={12}>
              <Form.Item
                name="firstname"
                label="Prénom"
                rules={[
                  {
                    required: true,
                    message: 'Merci de renseigner votre prénom',
                    whitespace: true,
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="surname"
                label="Nom de famille"
                rules={[
                  {
                    required: true,
                    message: 'Merci de renseigner votre nom de famille',
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item
                name="email"
                label="E-mail"
                rules={[
                  {
                    type: 'email',
                    message: 'The input is not valid E-mail!',
                  },
                  {
                    required: true,
                    message: 'Merci de rentrer votre e-mail',
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="phone"
                label="Numéro de téléphone"
                rules={[
                  {
                    required: true,
                    message: 'Merci de rentrer votre numéro de téléphone',
                  },
                ]}
              >
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="guestNumber"
                label="Nombre de couverts"
                rules={[
                  {
                    required: true,
                    message: 'Merci de rentrer le nombre de couvert',
                  },
                ]}
              >
                <InputNumber min={1} defaultValue={1} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="date"
                label="Date souhaitée"
                rules={[
                  {
                    type: 'object' as const,
                    required: true,
                    message: 'Merci de séléctionner votre date',
                  },
                ]}
              >
                <DatePicker />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="hour"
                label="Heure d'arrivée"
                rules={[
                  {
                    type: 'object' as const,
                    required: true,
                    message: `Merci de séléctionner votre heure d'arrivée`,
                  },
                ]}
              >
                <TimePicker />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="comment" label="Commentaire">
                <Input.TextArea placeholder="Merci de nous préciser si vous avez des allergies ou des régimes alimentaires spécifiques." />
              </Form.Item>
            </Col>
            <Col span={24} className="text-center">
              <LPSTButton type="primary" htmlType="submit">
                Réserver
              </LPSTButton>
            </Col>
          </Row>
        </Form>
      </Card>
    </div>
  );
};
