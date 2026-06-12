import { List, Row, Col } from 'antd';
import { NextPage } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  LPSTButton,
  LPSTImage,
  LPSTImageCard,
  LPSTRestaurantReservationForm,
} from '../components';

export const Home: NextPage = () => {
  const router = useRouter();

  const items = [
    {
      src: '/photos/home/restaurant-menu.jpg',
      title: 'Restaurant',
      route: '/restaurant',
      width: 1068,
      height: 1600,
    },
    {
      src: '/photos/home/catering-menu.jpg',
      title: 'Traiteur',
      route: '/catering',
      width: 5464,
      height: 8192,
    },
    {
      src: '/photos/home/wine-menu.jpg',
      title: 'Bar à vin',
      route: '/wine',
      width: 1068,
      height: 1600,
    },
    {
      src: '/photos/home/villa-menu.jpg',
      title: 'Hébergements',
      route: '/housing',
      width: 4000,
      height: 6000,
    },
  ];

  return (
    <>
      {/* Single descriptive H1 for the home page (visually hidden — the hero is
          an image). Primary on-page topical signal. */}
      <h1 className="sr-only">
        Le Petit Saint Thomas — restaurant gastronomique à La Garnache, en
        Vendée
      </h1>
      <section className="flex items-center justify-center relative">
        {/* Hero banner = LCP image: next/image with priority for preload +
            AVIF/WebP + responsive srcset. */}
        <Image
          src="/photos/home/banner.jpg"
          alt="Salle du restaurant gastronomique Le Petit Saint Thomas"
          width={1271}
          height={720}
          priority
          sizes="100vw"
          className="w-full h-auto object-cover"
        />
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton
            type="dashed"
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
          </LPSTButton>
          <LPSTButton type="dashed" onClick={() => router.push('/offer')}>
            Offrir une expérience
          </LPSTButton>
        </div>
      </section>
      <section className="hidden items-center justify-center bg-primary -mx-[100%] -mt-52 -mb-56 pt-36 pb-64 lg:flex">
        <LPSTImage
          className="max-w-xl"
          src="/logos/logo-large-white.svg"
          alt="Le Petit Saint Thomas"
        ></LPSTImage>
      </section>
      <section className="hidden invisible lg:block lg:visible">
        <List
          grid={{
            gutter: 16,
            column: 4,
            xs: 1,
            sm: 2,
            md: 4,
            lg: 4,
          }}
          dataSource={items}
          renderItem={(item) => {
            const cardInner = (
              <>
                <Image
                  src={item.src}
                  alt={item.title}
                  width={item.width}
                  height={item.height}
                  sizes="(max-width: 1024px) 50vw, 25vw"
                  className="w-full h-auto"
                />
                <span className="top-2/4 left-2/4 -translate-x-2/4 -translate-y-2/4 absolute flex items-center justify-center text-white uppercase font-semibold bg-black bg-opacity-50 cursor-pointer w-full h-full duration-300 hover:bg-opacity-0">
                  {item.title}
                </span>
              </>
            );
            // Real crawlable, keyboard-accessible links (antd Card has no href).
            const cover =
              item.route === '/housing' ? (
                <a
                  href="https://www.leclosdupetitsaintthomas.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative block text-center text-white"
                >
                  {cardInner}
                </a>
              ) : (
                <Link
                  href={item.route}
                  className="relative block text-center text-white"
                >
                  {cardInner}
                </Link>
              );

            return (
              <List.Item>
                <LPSTImageCard
                  cover={cover}
                  variant="borderless"
                  hoverable
                ></LPSTImageCard>
              </List.Item>
            );
          }}
        />
      </section>
      <Row
        className="p-12 bg-neutral-grey"
        gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}
      >
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <Image
              className="max-w-xs h-auto"
              src="/photos/home/david-magali.png"
              alt="David et Magali, propriétaires du Petit Saint Thomas"
              width={496}
              height={467}
              sizes="(max-width: 1024px) 100vw, 320px"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Restaurant
              <br />
              le Petit Saint Thomas
            </h3>
            <p>
              Un restaurant gastronomique en Vendée niché au coeur de la bande
              rétro-littorale vendéenne, entre Noirmoutier et Nantes.
            </p>
            <p>
              Restaurant BIB Michelin et Maître Restaurateur, Le Petit Saint
              Thomas travaille des produits locaux, de saison et 100%
              fait-maison.
            </p>
            <LPSTButton type="link" href="/about">
              En savoir plus
            </LPSTButton>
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
          </div>
        </Col>
      </Row>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <Image
              className="max-w-xs h-auto"
              src="/photos/home/catering.png"
              alt="Prestation traiteur du Petit Saint Thomas"
              width={491}
              height={466}
              sizes="(max-width: 1024px) 100vw, 320px"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Traiteur
              <br />
              le Petit Saint Thomas
            </h3>
            <p>
              A la recherche d’un traiteur mariage sur-mesure ? Découvrez nos
              prestations traiteur en Vendée et en Loire-Atlantique. Mariages,
              anniversaires, événements professionnels, événements particuliers…
              Confiez-nous vos plus beaux moments.
            </p>
            <LPSTButton type="link" href="/catering">
              En savoir plus
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row
        className="p-12 bg-neutral-grey"
        gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}
      >
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <Image
              className="max-w-xs h-auto"
              src="/photos/home/sarah.png"
              alt="Sarah Moinard, consultante en vin"
              width={496}
              height={467}
              sizes="(max-width: 1024px) 100vw, 320px"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Bar à Vins et à Manger
              <br />
              du Petit Saint Thomas
            </h3>
            <p>
              Découvrez-en plus sur le vin avec notre concept de bar à vins et à
              tapas, sortes de petits plats travaillés avec soin, à partager.
            </p>
            <p>
              Les soirées bar à vins ont lieu plusieurs fois dans l’année et
              sont animées par Sarah Moinard, consultante en vin.
            </p>
            <LPSTButton type="link" href="/wine">
              En savoir plus
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <Image
              className="max-w-xs h-auto"
              src="/photos/home/villa.png"
              alt="Les hébergements du Clos du Petit Saint Thomas"
              width={491}
              height={466}
              sizes="(max-width: 1024px) 100vw, 320px"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Les Hébergements
              <br />
              du Petit Saint Thomas
            </h3>
            <p>
              Niché au cœur du bourg historique de la Garnache, le Clos du Petit
              Saint Thomas vous accueille dans un cadre intimiste et haut de
              gamme de plus de 400m2. Jusqu’à 18 couchages à louer ou privatiser
              pour des évènements, retrouvailles, vacances…
            </p>
            <LPSTButton
              type="link"
              onClick={() => window.location.assign(
                'https://www.leclosdupetitsaintthomas.com/',
              )}
            >
              En savoir plus
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <LPSTRestaurantReservationForm />
    </>
  );
};

export default Home;
