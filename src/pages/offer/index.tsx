import { NextPage } from 'next';
import { Col, Row } from 'antd';
import { LPSTGallery, LPSTGalleryImage } from '../../components/gallery';
import { LPSTOffer, LPSTOfferType } from '../../components/offer';

export const Offer: NextPage = () => {
  const images: LPSTGalleryImage[] = [
    {
      src: '/photos/restaurant/gallery-1.jpg',
      alt: 'La salle',
    },
    {
      src: '/photos/restaurant/gallery-2.jpg',
      alt: 'Un dessert',
    },
    {
      src: '/photos/restaurant/gallery-3.jpg',
      alt: 'La deuxième salle',
    },
    {
      src: '/photos/restaurant/gallery-4.jpg',
      alt: 'Un plat',
    },
    {
      src: '/photos/restaurant/gallery-5.jpg',
      alt: 'Guide michelin',
    },
    {
      src: '/photos/restaurant/gallery-6.jpg',
      alt: 'Vu extérieur',
    },
  ];

  const offers: LPSTOfferType[] = [
    {
      src: '/photos/offer/offer-1.png',
      alt: 'Coffret saint thomas',
      value: '62RYDU9TLSXHJ',
    },
    {
      src: '/photos/offer/offer-2.png',
      alt: 'Coffret maraichin',
      value: 'HMVMTBH6SXNY2',
    },
    {
      src: '/photos/offer/offer-3.png',
      alt: 'Coffret découverte',
      value: '76693HM3279P8',
    },
    {
      src: '/photos/offer/offer-4.png',
      alt: 'Coffret à la carte',
      value: 'Z2LFBGE6LR7XL',
    },
    {
      src: '/photos/offer/offer-5.png',
      alt: 'Offrir un coffret cadeau',
    },
    {
      src: '/photos/offer/offer-6.jpg',
      alt: 'Escapade gourmande',
      width: 3024,
      height: 4032,
    },
  ];

  return (
    <>
      <Row className="text-center items-center justify-center bg-primary p-8 text-white gap-4 lg:px-32">
        <Col span={24}>
          <h1 className="text-5xl lg:text-7xl mb-0 !font-goudy">
            Les Bons Cadeaux
          </h1>
        </Col>
        <Col span={24}>
          <span>
            Pour une très bonne idée cadeau, régalez vos proches d&apos;un bon à
            valoir au restaurant Le Petit Saint Thomas à la date de leur choix.
            Valable 1 an à partir de la date d&apos;achat.
          </span>
        </Col>
        <Col span={24}>
          <span>
            Les bons cadeaux commandés en ligne sont envoyés sur l&apos;adresse
            mail de l&apos;acheteur. Il vous suffit de les imprimer et de les
            offrir. Vous pouvez aussi acheter vos bons cadeaux directement au
            restaurant !
          </span>
        </Col>
      </Row>
      <LPSTOffer offers={offers} />
      <LPSTGallery images={images} />
    </>
  );
};

export default Offer;
