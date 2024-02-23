import {
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Row,
  notification,
} from 'antd';
import { FC } from 'react';
import { LPSTButton } from '../../components';
import { RangePickerProps } from 'antd/es/date-picker';
import dayjs from 'dayjs';
import 'dayjs/plugin/weekday';
import { MailTwoTone } from '@ant-design/icons';

export const LPSTCateringReservationForm: FC = () => {
  const [form] = Form.useForm();
  const [api, contextHolder] = notification.useNotification();

  const openNotification = () => {
    api.info({
      icon: <MailTwoTone rev twoToneColor="#cf6429" />,
      message: <span className="font-medium">Devis</span>,
      description: (
        <span>
          Votre demande de devis a bien été envoyée.
          <br />
          Nous vous recontacterons prochainement.
        </span>
      ),
      duration: 5,
    });
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onFinish = (values: any) => {
    // Call HTTP endpoint to send the mail with the form values and save them in a database
    console.log(values);
    openNotification();
  };

  // We can only book starting from today
  const disabledDate: RangePickerProps['disabledDate'] = (
    current: dayjs.Dayjs
  ) => {
    return current && current <= dayjs().startOf('day');
  };

  return (
    <div className="bg-booking-catering-form bg-center bg-cover lg:py-24 ">
      <Card
        className="[&_*]:rounded-none rounded-none bg-white bg-opacity-80 lg:mx-24"
        title={
          <div className="flex justify-center items-center">
            <span className=" text-primary uppercase font-medium">
              Demande de devis prestation traiteur
            </span>
          </div>
        }
      >
        <div className="flex justify-center items-center">
          <span className="font-medium mb-6 text-center lg:mb-0">
            Votre demande de devis ne sera confirmée que lorsque vous aurez eu
            un retour de notre part.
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
              <Form.Item name="place" label="Lieu de l'évènement">
                <Input />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="date" label="Date de l'évènement">
                <DatePicker disabledDate={disabledDate} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="guestNumber" label="Nombre de convives attendus">
                <InputNumber min={1} defaultValue={1} />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="comment" label="Commentaire">
                <Input.TextArea placeholder="Merci de nous donner un maximum d’indications sur la nature de votre évènement et vos souhaits afin que nous puissions cibler au mieux votre demande." />
              </Form.Item>
            </Col>
            <Col span={24} className="text-center">
              {contextHolder}
              <LPSTButton type="primary" htmlType="submit">
                Envoyer
              </LPSTButton>
            </Col>
          </Row>
        </Form>
      </Card>
    </div>
  );
};
