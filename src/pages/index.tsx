import { List, Row, Col } from 'antd';
import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { LPSTButton, LPSTImage, LPSTImageCard } from '../components';

export const Home: NextPage = () => {
  const router = useRouter();

  const items = [
    {
      src: '/photos/about/wine-menu.jpg',
      title: 'Bar à vin',
      route: '/wine',
    },
    {
      src: '/photos/about/restaurant-menu.jpg',
      title: 'Restaurant',
      route: '/restaurant',
    },
    {
      src: '/photos/about/catering-menu.jpg',
      title: 'Traiteur',
      route: '/catering',
    },
    {
      src: '/photos/about/villa-menu.jpg',
      title: 'Villas',
      route: '/housing',
    },
  ];

  return (
    <>
      <section className="flex items-center justify-center relative">
        <LPSTImage
          src="/photos/about/banner.jpg"
          alt="banner"
          preview={false}
          className={'object-cover'}
        ></LPSTImage>
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton type="primary">Réservé une table</LPSTButton>
          <LPSTButton type="primary">Offrir une expérience</LPSTButton>
        </div>
      </section>
      <section>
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
                cover={<LPSTImage src={item.src} alt={item.title} />}
                bordered={false}
                onClick={() => router.push(item.route)}
                hoverable
              />
            </List.Item>
          )}
        />
      </section>
      <Row className="p-12 bg-neutral-grey">
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/about/david-magali.png"
              alt="David et Magali"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h4>Restaurant le Petit Saint Thomas</h4>
            <p>
              Un restaurant gastronomique en Vendée niché au coeur de la bande
              rétro-littorale vendéenne, entre Noirmoutier et Nantes.
            </p>
            <p>
              Restaurant BIB Michelin et Maître Restaurateur, Le Petit Saint
              Thomas travaille des produits locaux, de saison et 100%
              fait-maison.
            </p>
            <a>En savoir plus</a>
            <LPSTButton type="primary" className="h-auto !border-2">
              Réserver une table <br /> au restaurant
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12 bg-primary">
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/about/david-magali.png"
              alt="David et Magali"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex flex-col gap-2 text-center items-center justify-center">
            <h4>Restaurant le Petit Saint Thomas</h4>
            <p>
              Un restaurant gastronomique en Vendée niché au coeur de la bande
              rétro-littorale vendéenne, entre Noirmoutier et Nantes.
            </p>
            <p>
              Restaurant BIB Michelin et Maître Restaurateur, Le Petit Saint
              Thomas travaille des produits locaux, de saison et 100%
              fait-maison.
            </p>
            <a>En savoir plus</a>
          </div>
        </Col>
      </Row>
    </>
  );
};

export default Home;
