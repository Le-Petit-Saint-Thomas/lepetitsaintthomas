import { Row, Col } from 'antd';
import { NextPage } from 'next';
import Image from 'next/image';
import {
  LPSTButton,
  LPSTCarousel,
  LPSTImage,
  LPSTReview,
} from '../../components';
import { LPSTGallery } from '../../components/gallery';
import router from 'next/router';
import { Review } from '../../components/review/review';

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

  const images = [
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

  const reviews: Review[] = [
    {
      content:
        'Le chef de cuisine et son équipe font preuve d’une grande créativité. La cave est fort sympathique, le service très agréable et Magali guide parfaitement la clientèle dans le choix des vins.',
      user: 'S. Guenot',
    },
    {
      content: `L'accueil est très agréable. Les saveurs étaient magnifiques à
      découvrir à chaque plat. Il faut, selon moi, voir ce lieu pas
      vraiment comme un restaurant mais comme un lieu d'exposition
      d'art.`,
      user: 'A. Hivert',
    },
    {
      content: `Tout bonnement un régal pour les papilles. Les produits cuisinés
      sont de saison, le service irréprochable et le cadre magnifique.`,
      user: 'C. Gibier',
    },
  ];

  return (
    <>
      {/* Mobile h1 (the decorative desktop h1 below is hidden under lg). */}
      <h1 className="sr-only lg:hidden">
        Le restaurant gastronomique du Petit Saint Thomas à La Garnache, en
        Vendée
      </h1>
      <section className="flex items-center justify-center relative">
        {/* Banner = LCP: next/image (priority) replaces the CSS background +
            the invisible duplicate-fetch spacer. */}
        <Image
          src="/photos/restaurant/banner.jpg"
          alt="Façade du restaurant Le Petit Saint Thomas, Maître Restaurateur"
          width={1271}
          height={720}
          priority
          sizes="100vw"
          className="w-full h-auto object-cover"
        />
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton
            type="dashed"
            className="h-auto bg-transparent text-white"
            onClick={() =>
              router.push({
                pathname: '/booking',
                query: {
                  type: 'restaurant',
                },
              })
            }
          >
            Réserver une table <br /> au restaurant
          </LPSTButton>
        </div>
      </section>
      <section className="hidden lg:flex items-center bg-primary -mx-[100%] -mt-64 h-96">
        <h1 className="text-7xl -mb-16 ml-[34%] !font-goudy text-white z-50">
          Restaurant
          <br /> gastronomique
        </h1>
      </section>
      <Row
        className="p-12"
        gutter={[
          { xs: 0, lg: 64 },
          { xs: 32, lg: 64 },
        ]}
      >
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <LPSTCarousel items={carouselItems}></LPSTCarousel>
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
              <LPSTButton
                type="primary"
                className="h-auto"
                onClick={() =>
                  router.push({
                    pathname: '/booking',
                    query: {
                      type: 'restaurant',
                    },
                  })
                }
              >
                Réserver une table <br /> au restaurant
              </LPSTButton>
              <LPSTButton
                type="primary"
                className="h-auto"
                href="mailto:reservationssaintthomas@gmail.com"
              >
                Demande de <br /> privatisation
              </LPSTButton>
            </div>
          </div>
        </Col>
      </Row>
      <Row
        className="p-12 bg-neutral-grey"
        gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}
      >
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/restaurant/menu.png"
              alt="photo d'un plat"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">Notre CARTE</h3>
            <p>
              Découvrez les menus et choix à la carte de cette saison. Pour
              toute demande spécifique, merci de nous contacter directement.
            </p>
            <LPSTButton type="primary" onClick={() => router.push('/menu')}>
              Consulter la carte
            </LPSTButton>
            <LPSTButton
              type="primary"
              onClick={() => router.push('/christmas')}
            >
              Fêtes de fin d&apos;année 2024
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row
        className="p-12"
        gutter={[
          { xs: 0, lg: 32 },
          { xs: 32, lg: 32 },
        ]}
      >
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">Bons Cadeaux à OFFRIR</h3>
            <p>
              Pour une très bonne idée cadeau, régalez vos proches d’un bon pour
              une « escapade gourmande » à valoir au restaurant Le Petit Saint
              Thomas à la date de leur choix. Valable 1 an à partir de la date
              d’achat.
            </p>
            <LPSTButton type="primary" onClick={() => router.push('/offer')}>
              Offrir une expérience
            </LPSTButton>
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">Commande à EMPORTER</h3>
            <p>
              Le Petit Saint Thomas s&apos;invite chez vous... Commandez nos
              plats à emporter. Disponible sur réservation au 02 51 49 05 99 ou
              reservationssaintthomas@gmail.com
            </p>
            <LPSTButton type="primary" onClick={() => router.push('/takeaway')}>
              Plats à emporter
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <LPSTReview reviews={reviews} />
      <LPSTGallery images={images} />
      <section className="flex items-center justify-center relative bg-restaurant-footer bg-center bg-cover">
        {/* Ugly find a work around to set the background image heigth without loading the image and make it transparent */}
        <LPSTImage
          src="/photos/restaurant/footer.jpg"
          alt="Bannière maitre restaurateur"
          preview={false}
          className="opacity-0 max-h-[377px]"
        ></LPSTImage>
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton
            type="default"
            className="h-auto bg-transparent text-white"
            onClick={() =>
              router.push({
                pathname: '/booking',
                query: {
                  type: 'restaurant',
                },
              })
            }
          >
            Réserver une table
            <br />
            au restaurant
          </LPSTButton>
        </div>
      </section>
    </>
  );
};

export default Restaurant;
