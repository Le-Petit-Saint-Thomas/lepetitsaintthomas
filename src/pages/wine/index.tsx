import { Row, Col } from 'antd';
import { NextPage } from 'next';
import Image from 'next/image';
import { LPSTButton, LPSTImage } from '../../components';
import { LPSTGallery } from '../../components/gallery';

export const Wine: NextPage = () => {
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
      {/* Mobile h1 (the decorative desktop h1 below is hidden under lg). */}
      <h1 className="sr-only lg:hidden">
        Le bar à vins et à manger du Petit Saint Thomas
      </h1>
      <section className="flex items-center justify-center relative">
        {/* Banner = LCP: next/image (priority) replaces the CSS background +
            the invisible duplicate-fetch spacer. */}
        <Image
          src="/photos/wine/banner.jpg"
          alt="Bar à vins et à manger du Petit Saint Thomas"
          width={1271}
          height={720}
          priority
          sizes="100vw"
          className="w-full h-auto object-cover"
        />
      </section>
      <section className="hidden lg:flex items-center bg-primary -mx-[100%] -mt-64 h-96">
        <h1 className="text-7xl -mb-32 ml-[34%] !font-goudy text-white z-50">
          Bar à vins et à manger
        </h1>
      </section>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/wine/wine-tasting.png"
              alt="Villa"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 1 }}>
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
              <LPSTButton type="primary" className="h-auto mt-8">
                Découvrir
                <br />
                les prochaines soirées
              </LPSTButton>
            </span>
          </div>
        </Col>
      </Row>
      <LPSTGallery images={images} />
      <section className="flex items-center justify-center relative bg-wine-footer bg-center bg-cover">
        {/* Ugly find a work around to set the background image heigth without loading the image and make it transparent */}
        <LPSTImage
          src="/photos/wine/footer.jpg"
          alt="Bannière bar à vin"
          height={377}
          preview={false}
          className="opacity-0"
        ></LPSTImage>
      </section>
    </>
  );
};

export default Wine;
