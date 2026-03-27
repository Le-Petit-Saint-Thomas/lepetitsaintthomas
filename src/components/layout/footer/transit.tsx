import { Col, Row } from 'antd';
import { FC } from 'react';
import { LCSTImage } from '../../image';
import { useRouter } from 'next/router';
import { LCSTButton } from '../../button';
import { FacebookIcon, InstagramIcon } from '../../icons';

export const LCSTFooterTransit: FC = () => {
  const router = useRouter();
  return (
    <section className="bg-primary px-12 py-12">
      <Row
        gutter={[
          { xs: 0, md: 0 },
          { xs: 32, md: 0 },
        ]}
      >
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12 }}>
          <h5 className="text-white text-xl mb-4">Nous rejoindre</h5>
          <br />
          <h6 className="text-xs">Avion</h6>
          <p className="text-white mb-6">
            35 minutes depuis l&apos;aéroport de Nantes
          </p>
          <h6 className="text-xs">Train</h6>
          <p className="text-white mb-0">
            10 minutes depuis la gare TER de Challans
          </p>
          <p className="text-white mb-0">
            35 minutes depuis la gare TGV de La Roche sur Yon
          </p>
          <p className="text-white mb-6">
            40 minutes depuis la gare TGV de Nantes
          </p>
          <h6 className="text-xs">Voiture</h6>
          <p className="text-white mb-0">4 heures depuis Paris</p>
          <p className="text-white mb-0">1h30 depuis la Rochelle</p>
        </Col>
        <Col
          className="md:text-right"
          xs={{ span: 24, order: 1 }}
          md={{ span: 12, order: 2 }}
        >
          <LCSTImage
            className="hover:cursor-pointer mb-6"
            src="/logos/logo-white.svg"
            width={170}
            onClick={() => router.push('/')}
          ></LCSTImage>
          <p className="mb-0 not-italic">Meublés de tourisme 4 étoiles</p>
          <p className="mb-0 not-italic">Centre bourg</p>
          <p className="not-italic mb-6">85710 La Garnache</p>
          <p className="mb-0 not-italic">02 51 49 05 99</p>
          <p className="not-italic mb-6">
            contact@leclosdupetitsaintthomas.com
          </p>
          <div>
            <LCSTButton
              className="mr-2"
              type="default"
              shape="circle"
              href="https://www.facebook.com/leclosdupetitsaintthomas"
              target="_blank"
            >
              <FacebookIcon />
            </LCSTButton>
            <LCSTButton
              type="default"
              shape="circle"
              href="https://www.instagram.com/leclosdupetitsaintthomas/"
              target="_blank"
            >
              <InstagramIcon />
            </LCSTButton>
          </div>
        </Col>
      </Row>
    </section>
  );
};
