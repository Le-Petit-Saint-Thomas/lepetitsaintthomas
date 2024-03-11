import { FC } from 'react';
import { Col, Input, Row, Form, notification } from 'antd';
import { LPSTButton } from '../../button';
import { ContactsTwoTone } from '@ant-design/icons';
import { useCreateNewsletterSubscription } from '../../../hooks';

type FormValues = {
  email: string;
};

export const LPSTFooterNewsletter: FC = () => {
  const [form] = Form.useForm();
  const [api, contextHolder] = notification.useNotification();
  const { createNewsletterSubscription, isMutating } =
    useCreateNewsletterSubscription();

  const openNotification = () => {
    api.info({
      icon: <ContactsTwoTone rev twoToneColor="#cf6429" />,
      message: <span className="font-medium">Newsletter</span>,
      description: (
        <span>
          Votre inscription à notre newsletter a bien été prise en compte.
        </span>
      ),
      duration: 5,
    });
  };

  const errorNotification = () => {
    api.error({
      message: <span className="font-medium">Newsletter</span>,
      description: (
        <span>
          Une erreur est survenue lors de votre inscription à notre newsletter.
          Merci de réessayer ultérieurement.
        </span>
      ),
      duration: 5,
    });
  };

  const onSubmit = async (values: FormValues) => {
    try {
      await createNewsletterSubscription({
        ...values,
      });
      openNotification();
    } catch (error) {
      errorNotification();
    }
  };

  return (
    <Col
      className="border-white border-x border-y-0 lg:border-solid [&_*]:font-barlow"
      xs={24}
      lg={8}
    >
      <Row className="px-12 gap-4">
        <Col
          className="border-solid border-0  border-b-2 border-primary max-w-[30px]"
          xs={24}
        >
          <h3 className="font-semibold uppercase">Newsletter</h3>
        </Col>
        <Col className="items-center" xs={24}>
          {contextHolder}
          <span>
            Inscrivez-vous à notre newsletter pour ne rien rater de nos
            actualités.
            <Form form={form} className="[&>*]:mb-4 mt-4" onFinish={onSubmit}>
              <Form.Item
                name="email"
                required
                rules={[
                  { required: true, message: 'Entrez une adresse email' },
                  {
                    pattern: /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
                    message: 'Adresse mail non valide',
                  },
                ]}
              >
                <Input
                  className="bg-[#404040] text-white rounded-none placeholder:text-white"
                  placeholder="Entrez votre email"
                ></Input>
              </Form.Item>
              <Form.Item>
                <LPSTButton
                  className="bg-[#404040] text-white"
                  type="default"
                  htmlType="submit"
                  loading={isMutating}
                >
                  S&apos;abonner
                </LPSTButton>
              </Form.Item>
            </Form>
          </span>
        </Col>
      </Row>
    </Col>
  );
};
