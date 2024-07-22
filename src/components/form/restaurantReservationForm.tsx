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
import { LCSTButton } from '../../components';
import { RangePickerProps } from 'antd/es/date-picker';
import dayjs from 'dayjs';
import { MailTwoTone } from '@ant-design/icons';
import { useCreateBooking } from '../../hooks/booking/booking';

export const LCSTRestaurantReservationForm: FC = () => {
  const [form] = Form.useForm();
  const [api, contextHolder] = notification.useNotification();
  const { createBooking, isMutating } = useCreateBooking();

  const openNotification = () => {
    api.info({
      icon: <MailTwoTone twoToneColor="#cf6429" />,
      message: <span className="font-medium">Réservation</span>,
      description: (
        <span>
          Votre demande de réservation a bien été envoyée. Nous vous
          recontacterons pour confirmer votre réservation.
        </span>
      ),
      duration: 5,
    });
  };

  const errorNotification = () => {
    api.error({
      message: <span className="font-medium">Réservation</span>,
      description: (
        <span>
          Nous n&apos;avons pas pu enregistrer votre réservation. Merci de nous
          contacter par téléphone ou directement par mail.
        </span>
      ),
      duration: 5,
    });
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const onFinish = async (values: any) => {
    try {
      await createBooking({
        ...values,
        category: 'RESTAURANT',
      });
      openNotification();
    } catch (error) {
      errorNotification();
    }
  };

  // We can only book starting from today and not on Monday or Tuesday
  const disabledDate: RangePickerProps['disabledDate'] = (current) => {
    return (
      (current && current < dayjs().startOf('day')) ||
      current.day() === 1 ||
      current.day() === 2
    );
  };

  // We can book a table from 12:00 to 13:30 and from 19:30 to 21:00
  const disabledTime = () => {
    const generateHours = (excludeValues: number[]): number[] => {
      const hours: number[] = [];

      for (let i = 0; i <= 60; i++) {
        if (!excludeValues.includes(i)) {
          hours.push(i);
        }
      }

      return hours;
    };

    return {
      disabledHours: () => [
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 22, 23,
      ],
      disabledMinutes: (selectedHour: number) => {
        if (selectedHour === 12) {
          return [...generateHours([0, 15, 30, 45])];
        } else if (selectedHour === 13) {
          return [...generateHours([0, 15, 30])];
        } else if (selectedHour === 19) {
          return [...generateHours([30, 45])];
        } else if (selectedHour === 20) {
          return [...generateHours([0, 15, 30, 45])];
        } else if (selectedHour === 21) {
          return [...generateHours([0])];
        }

        return [];
      },
    };
  };

  return (
    <div className="bg-booking-restaurant-form bg-center bg-cover lg:py-24">
      <Card
        className="[&_*]:rounded-none rounded-none bg-white bg-opacity-80 lg:mx-24 [&_*]:!font-barlow"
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
                name="firstName"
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
                name="lastName"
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
                    message: 'The input is not valid e-mail!',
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
                name="seats"
                label="Nombre de couverts"
                rules={[
                  {
                    required: true,
                    message: 'Merci de rentrer le nombre de couvert',
                  },
                ]}
              >
                <InputNumber min={1} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                name="arrivalDate"
                label="Date souhaitée"
                rules={[
                  {
                    type: 'object' as const,
                    required: true,
                    message: 'Merci de séléctionner votre date de réservation',
                  },
                ]}
              >
                <DatePicker
                  format={'YYYY-MM-DD HH:mm'}
                  disabledDate={disabledDate}
                  disabledTime={disabledTime}
                  hideDisabledOptions={true}
                  needConfirm={true}
                  showTime
                />
              </Form.Item>
            </Col>
            <Col span={24}>
              <Form.Item name="comment" label="Commentaire">
                <Input.TextArea placeholder="Merci de nous préciser si vous avez des allergies ou des régimes alimentaires spécifiques." />
              </Form.Item>
            </Col>
            <Col span={24} className="text-center">
              {contextHolder}
              <LCSTButton type="primary" htmlType="submit" loading={isMutating}>
                Réserver
              </LCSTButton>
            </Col>
          </Row>
        </Form>
      </Card>
    </div>
  );
};
