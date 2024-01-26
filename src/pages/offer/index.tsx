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
      value: '6B3Z5RGG2FWWC',
    },
    {
      src: '/photos/offer/offer-2.png',
      alt: 'Coffret maraichin',
      value: '5LB97YPVDVSVJ',
    },
    {
      src: '/photos/offer/offer-3.png',
      alt: 'Coffret découverte',
      value: 'XSHAZLWSQLDZA',
    },
    {
      src: '/photos/offer/offer-4.png',
      alt: 'Coffret à la carte',
    },
    {
      src: '/photos/offer/offer-5.png',
      alt: 'Offrir un coffret cadeau',
    },
    {
      src: '/photos/offer/offer-6.jpg',
      alt: 'Escapade gourmande',
    },
  ];

  return (
    <>
      <Row className="flex flex-col gap-4 text-center items-center justify-center bg-primary py-4 text-white">
        <Row gutter={{ xs: 8, sm: 16, md: 24, lg: 32 }}>
          <Col span={24}>
            <h3 className="text-7xl mb-0 !font-goudy">Les Bons Cadeaux</h3>
          </Col>
          <Col span={12} offset={6}>
            <span>
              Pour une très bonne idée cadeau, régalez vos proches d’un BON
              CADEAU à valoir 1 an au restaurant le Petit Saint Thomas. Vous
              pouvez désormais payer directement en ligne via notre plateforme
              sécurisée.
              <br />
              <br />A la réception du règlement, nous vous adresserons la carte
              cadeau par voie postale ou à retirer au restaurant.
              <br />
              *Valable 1 an à partir de la date d’achat.
            </span>
          </Col>
        </Row>
      </Row>
      <LPSTOffer offers={offers} />
      <LPSTGallery images={images} />
    </>
  );
};

export default Offer;
