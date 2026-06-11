import { List, Row, Col } from 'antd';
import { NextPage } from 'next';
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
    },
    {
      src: '/photos/home/catering-menu.jpg',
      title: 'Traiteur',
      route: '/catering',
    },
    {
      src: '/photos/home/wine-menu.jpg',
      title: 'Bar à vin',
      route: '/wine',
    },
    {
      src: '/photos/home/villa-menu.jpg',
      title: 'Hébergements',
      route: '/housing',
    },
  ];

  return (
    <>
      <section className="flex items-center justify-center relative">
        <LPSTImage
          src="/photos/home/banner.jpg"
          alt="banner"
          preview={false}
          className={'object-cover'}
        ></LPSTImage>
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
          alt="logo"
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
          renderItem={(item) => (
            <List.Item>
              <LPSTImageCard
                cover={
                  <div className="relative text-center text-white">
                    <LPSTImage src={item.src} alt={item.title} />
                    <span className="top-2/4 left-2/4 -translate-x-2/4 -translate-y-2/4 absolute flex items-center justify-center text-white uppercase font-semibold bg-black bg-opacity-50 cursor-pointer w-full h-full duration-300 hover:bg-opacity-0">
                      {item.title}
                    </span>
                  </div>
                }
                variant="borderless"
                onClick={() => item.route !== '/housing' ? router.push(item.route) : window.location.assign('https://www.leclosdupetitsaintthomas.com/')}
                hoverable
              ></LPSTImageCard>
            </List.Item>
          )}
        />
      </section>
      <Row
        className="p-12 bg-neutral-grey"
        gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}
      >
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/home/david-magali.png"
              alt="David et Magali"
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
            <LPSTButton type="link" onClick={() => router.push('/about')}>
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
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/home/catering.png"
              alt=""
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
            <LPSTButton type="link" onClick={() => router.push('/catering')}>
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
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/home/sarah.png"
              alt="Sarah"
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
            <LPSTButton type="link" onClick={() => router.push('/wine')}>
              En savoir plus
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/home/villa.png"
              alt="Villa"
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
