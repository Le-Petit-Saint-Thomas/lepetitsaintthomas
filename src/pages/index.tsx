import { List } from 'antd';
import { NextPage } from 'next';
import { useRouter } from 'next/router';
import { LPSTImageCard, LPSTImageText } from '../components';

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
      <section>
        <img src="/photos/about/banner.jpg" alt="banner"></img>
      </section>
      <section>
        <List
          grid={{
            gutter: 16,
            column: 4,
            xs: 1,
            sm: 2,
            md: 2,
            lg: 4,
          }}
          dataSource={items}
          renderItem={(item) => (
            <List.Item>
              <LPSTImageCard
                className='[&>.ant-card-cover]:relative [&>.ant-card-cover]:text-center'
                cover={<LPSTImageText src={item.src} alt={item.title} />}
                bordered={false}
                onClick={() => router.push(item.route)}
                hoverable
              />
            </List.Item>
          )}
        />
      </section>
    </>
  );
};

export default Home;
