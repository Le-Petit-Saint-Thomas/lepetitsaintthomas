import { List, Row, Col } from 'antd';
import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { LPSTButton, LPSTImage, LPSTImageCard } from '../components';
import { RestaurantReservationForm } from './booking/RestaurantReservationForm';

export const Home: NextPage = () => {
  const router = useRouter();

  const items = [
    {
      src: '/photos/home/wine-menu.jpg',
      title: 'Bar à vin',
      route: '/wine',
    },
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
      src: '/photos/home/villa-menu.jpg',
      title: 'Villas',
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
            className="bg-transparent text-white"
            type="default"
            onClick={() =>
              router.push({
                pathname: '/booking',
                query: {
                  type: 'restaurant',
                },
              })
            }
          >
            Réservé une table
          </LPSTButton>
          <LPSTButton
            className="bg-transparent text-white"
            type="default"
            onClick={() => router.push('/offer')}
          >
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
      <section className='hidden invisible lg:block lg:visible'>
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
                bordered={false}
                onClick={() => router.push(item.route)}
                hoverable
              ></LPSTImageCard>
            </List.Item>
          )}
        />
      </section>
      <Row className="p-12 bg-neutral-grey" gutter={[{xs: 0}, {xs: 32}]}>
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
            <LPSTButton type="link" onClick={() => router.push('/about')}>En savoir plus</LPSTButton>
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
      <Row className="p-12" gutter={[{xs: 0}, {xs: 32}]}>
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
            <LPSTButton type="link" onClick={() => router.push('/catering')}>En savoir plus</LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12 bg-neutral-grey" gutter={[{xs: 0}, {xs: 32}]}>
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
              Découvrez votre nouveau bar à vins en Vendée. Concept de bar à
              vins et bar à tapas, découvrez une sélection de vins et de petits
              plats travaillés avec soin, à partager.
            </p>
            <p>
              Profitez du bar à vin et à manger les jeudi et vendredi soir et
              lors de nos soirées dégustation de vin…
            </p>
            <LPSTButton type="link" onClick={() => router.push('/wine')}>En savoir plus</LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12" gutter={[{xs: 0}, {xs: 32}]}>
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
              Les Villas
              <br />
              du Petit Saint Thomas
            </h3>
            <p>
              Et pourquoi ne pas privatiser ou louer une villa en Vendée ?
              Découvrez nos deux gîtes en Vendée avec piscine. Non loin du bord
              de mer, à proximité de la ville et des activités, choisissez la
              villa au charme d’antan ou la villa d’architecte…
            </p>
            <LPSTButton type="link" onClick={() => router.push('/housing')}>Bientôt disponible</LPSTButton>
          </div>
        </Col>
      </Row>
      <RestaurantReservationForm />
    </>
  );
};

export default Home;
