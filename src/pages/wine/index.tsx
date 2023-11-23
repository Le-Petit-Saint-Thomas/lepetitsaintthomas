import { Row, Col } from 'antd';
import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { LPSTButton, LPSTImage } from '../../components';
import { LPSTGallery } from '../../components/gallery';

export const Wine: NextPage = () => {
  const router = useRouter();

  const images = [
    {
      src: '/photos/wine/gallery-1.jpg',
      alt: 'La salle',
    },
    {
      src: '/photos/wine/gallery-2.jpg',
      alt: 'Un dessert',
    },
    {
      src: '/photos/wine/gallery-3.jpg',
      alt: 'La deuxième salle',
    },
    {
      src: '/photos/wine/gallery-4.jpg',
      alt: 'Un plat',
    },
    {
      src: '/photos/wine/gallery-5.jpg',
      alt: 'Guide michelin',
    },
    {
      src: '/photos/wine/gallery-6.jpg',
      alt: 'Vu extérieur',
    },
  ];

  return (
    <>
      <section className="flex items-center justify-center relative">
        <LPSTImage
          src="/photos/wine/banner.jpg"
          alt="banner"
          preview={false}
          className={'object-cover'}
        ></LPSTImage>
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton
            type="default"
            className="bg-transparent border-white text-white hover:bg-white hover:border-transparent hover:text-primary h-auto !border-2"
          >
            Réserver une table
            <br />
            au bar à vins
          </LPSTButton>
        </div>
      </section>
      <section className="flex items-center bg-primary -mx-24 -mt-64 h-96">
        <h1 className="text-7xl -mb-32 ml-96 !font-goudy text-white z-50">
          Bar à vins et à manger
        </h1>
      </section>
      <Row className="p-12">
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/wine/wine-tasting.png"
              alt="Villa"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Nos soirées
              <br />
              dégustation de vins
            </h3>
            <p>
              Ces soirées vous permettent de (re)découvrir et d&apos;approfondir
              vos connaissances sur le vin, tout en passant un agréable moment.
              Basées sur la convivialité, ces soirées vous permettent de
              déguster les vins et de goûter aux accords concoctés par le chef.
            </p>
            <span className="text-sm font-barlow">
              Sur réservation
              <br />
              au
              <LPSTButton
                type="link"
                className="[&_span]:text-black hover:[&_span]:text-primary h-auto leading-tight font-semibold p-0 px-1"
                href="tel:+330251490599"
              >
                02 51 49 05 99
              </LPSTButton>
              ou par mail à
              <LPSTButton
                type="link"
                className="[&_span]:first-letter:lowercase [&_span]:text-black hover:[&_span]:text-primary h-auto font-semibold p-0 pl-1"
                href="mailto:reservationssaintthomas@gmail.com"
              >
                reservationssaintthomas@gmail.com
              </LPSTButton>
              <br />
              <LPSTButton type="primary" className="h-auto mt-8 !border-2">
                Découvrir
                <br />
                les prochaines soirées
              </LPSTButton>
            </span>
          </div>
        </Col>
      </Row>
      <LPSTGallery images={images} />
    </>
  );
};

export default Wine;
