import { Row, Col } from 'antd';
import { NextPage } from 'next';
import { LPSTButton, LPSTCarousel, LPSTImage } from '../../components';

export const Restaurant: NextPage = () => {
  const carouselItems = [
    {
      src: '/photos/restaurant/carousel-room.jpg',
      title: 'La salle',
    },
    {
      src: '/photos/restaurant/carousel-veranda.jpg',
      title: 'La véranda',
    },
    {
      src: '/photos/restaurant/carousel-terrace.jpg',
      title: 'La terrasse',
    },
  ];

  const galleryItems = [
    {
      src: '/photos/restaurant/gallery-1.jpg',
      title: 'La salle',
    },
    {
      src: '/photos/restaurant/gallery-2.jpg',
      title: 'Un dessert',
    },
    {
      src: '/photos/restaurant/gallery-3.jpg',
      title: 'La deuxième salle',
    },
    {
      src: '/photos/restaurant/gallery-4.jpg',
      title: 'Un plat',
    },
    {
      src: '/photos/restaurant/gallery-5.jpg',
      title: 'Guide michelin',
    },
    {
      src: '/photos/restaurant/gallery-6.jpg',
      title: 'Vu extérieur',
    },
  ];

  return (
    <>
      <section className="flex items-center justify-center relative">
        <LPSTImage
          src="/photos/restaurant/banner.jpg"
          alt="banner"
          preview={false}
          className={'object-cover'}
        ></LPSTImage>
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton type='primary' className="h-auto bg-transparent text-white">
            Réservé une table <br /> au restaurant
          </LPSTButton>
        </div>
      </section>
      <Row className="p-12 bg-neutral-grey">
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <LPSTCarousel
            items={carouselItems}
          ></LPSTCarousel>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Réserver ou privatiser
              <br />
              le restaurant
            </h3>
            <p>
              Découvrez une cuisine locale revisitée, issue de produits locaux
              et respectueux de la nature. Des mets concoctés au fil des saisons
              et faits maison par David Bourmaud et sa brigade. <br />
              Côté salle, c’est Magali et son équipe qui vous accueillent
              chaleureusement et vous proposent un large choix de vins
              sélectionnés avec soin. Vous souhaitez privatiser le restaurant
              pour un événement ? Contactez-nous directement.
            </p>
            <div className="flex flex-col gap-2">
              <LPSTButton type="primary" className="h-auto !border-2">
                Réserver une table <br /> au restaurant
              </LPSTButton>
              <LPSTButton type="primary" className="h-auto !border-2">
                Demande de <br /> privatisation
              </LPSTButton>
            </div>
          </div>
        </Col>
      </Row>
      <Row className="p-12">
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/restaurant/menu.jpg"
              alt="photo d'un plat"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Notre CARTE
            </h3>
            <p>
              Découvrez les menus et choix à la carte de cette saison. Pour toute demande spécifique, merci de nous contacter directement.
            </p>
            <LPSTButton type='primary'>Consulter la carte</LPSTButton> {/* TODO: Add link to carte */}
          </div>
        </Col>
      </Row>
      <Row className="p-12">
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Bons Cadeaux à OFFRIR
            </h3>
            <p>
              Découvrez les menus et choix à la carte de cette saison. Pour toute demande spécifique, merci de nous contacter directement.
            </p>
            <LPSTButton type='primary'>Offrir une expérience</LPSTButton> {/* TODO: Add link to bon cadeau + icon */}
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Commande à EMPORTER
            </h3>
            <p>
                Le Petit Saint Thomas s&apos;invite chez vous... Commandez nos plats à emporter. Disponible sur réservation au 02 51 49 05 99 ou reservationssaintthomas@gmail.com
            </p>
            <LPSTButton type='primary'>Plats à emporter</LPSTButton> {/* TODO: Add link to plat à emporter */}
          </div>
        </Col>
      </Row>
        <section className="flex items-center justify-center bg-primary py-4">
          <span className='text-white text-3xl'>Ils ont adoré...</span>
          {/* TODO: Bind Google Reviews here */}
        </section>
      <Row>

      </Row>
      <Row>
        {galleryItems.map((item) => {
          return (
            <>
              <Col xs={24} xl={8}>
                <LPSTImage
                  src={item.src}
                  alt={item.title}
                />
              </Col>
            </>
          )
        })}
      </Row>
      <section className="flex items-center justify-center relative">
        <LPSTImage
          src="/photos/about/banner.jpg" /* TODO: Change picture */
          alt="banner"
          preview={false}
          className={'object-cover'}
        ></LPSTImage>
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton type='default' className="h-auto bg-transparent text-white">
            Réservé une table <br /> au restaurant
          </LPSTButton>
        </div>
      </section>
    </>
  );
};

export default Restaurant;
