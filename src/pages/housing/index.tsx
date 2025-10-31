import { Col, Row } from 'antd';
import { NextPage } from 'next';
import { LCSTGalleryImage, LCSTHousingGallery } from '../../components';

export const Housing: NextPage = () => {
  const artyImages: LCSTGalleryImage[] = [
    {
      src: '/photos/housing/arty-gallery1.jpg',
      alt: 'Réunion',
    },
    {
      src: '/photos/housing/arty-gallery2.jpg',
      alt: 'Table à mangé',
    },
    {
      src: '/photos/housing/arty-gallery3.jpg',
      alt: 'Amuse-bouche',
    },
    {
      src: '/photos/housing/arty-gallery4.jpg',
      alt: 'Travail',
    },
    {
      src: '/photos/housing/arty-gallery5.jpg',
      alt: 'Travail',
    },
    {
      src: '/photos/housing/arty-gallery6.jpg',
      alt: 'Travail',
    },
  ];

  const artisteImages: LCSTGalleryImage[] = [
    {
      src: '/photos/housing/artiste-gallery1.jpg',
      alt: 'Réunion',
    },
    {
      src: '/photos/housing/artiste-gallery2.jpg',
      alt: 'Table à mangé',
    },
    {
      src: '/photos/housing/artiste-gallery3.jpg',
      alt: 'Amuse-bouche',
    },
    {
      src: '/photos/housing/artiste-gallery4.jpg',
      alt: 'Travail',
    },
    {
      src: '/photos/housing/artiste-gallery5.jpg',
      alt: 'Travail',
    },
    {
      src: '/photos/housing/artiste-gallery6.jpg',
      alt: 'Travail',
    },
  ];

  const patioImages: LCSTGalleryImage[] = [
    {
      src: '/photos/housing/patio-gallery1.jpg',
      alt: 'Réunion',
    },
    {
      src: '/photos/housing/patio-gallery2.jpg',
      alt: 'Table à mangé',
    },
    {
      src: '/photos/housing/patio-gallery3.jpg',
      alt: 'Amuse-bouche',
    },
    {
      src: '/photos/housing/patio-gallery4.jpg',
      alt: 'Travail',
    },
    {
      src: '/photos/housing/patio-gallery5.jpg',
      alt: 'Travail',
    },
    {
      src: '/photos/housing/patio-gallery6.jpg',
      alt: 'Réunion',
    },
  ];

  return (
    <div>
      <section className="px-12 py-12 md:py-24">
        <Row gutter={[0, { xs: 32, md: 48 }]}>
          <Col xs={{ span: 24 }} md={{ span: 12 }}>
            <h3 className="text-2xl uppercase pb-4">La villa arty</h3>
            <p className="text-justify pr-6">
              La Villa Arty est une maison sur 2 niveaux à louer tout au long de
              l&apos;année, classée 4 étoiles. Elle peut accueillir jusqu&apos;à
              12 personnes et possède son entrée privative. La décoration se
              veut &quot;Arty&quot;, marquée par des touches artistiques fortes
              et la mise à l’honneur de nos artistes locaux. Profitez des
              chambres Paul Baudry, Henry Simon, Florelle...
              <br />
              <br />​ Au rez-de-chaussée, trois belles pièces de vie : un salon
              douillet avec deux canapés doubles convertibles, une salle à
              manger conviviale, une cuisine entièrement équipée. Dans la pièce
              où était autrefois le four à bois, vous découvrirez aujourd’hui un
              sauna quatre places ainsi qu’une salle de douche et wc.
              <br />
              <br />
              ​Quatre chambres doubles et spacieuses, chacune accompagnée de sa
              propre salle de bain, occupent l’étage. Desservi par un vieil
              escalier en bois, le palier des chambres donne sur le patio
              intérieur.
              <br />
              <br />
              ​La Villa Arty (12 couchages) se réserve{' '}
              <span>seule ou avec</span> l’Atelier d’Artistes (6 couchages) pour
              totalement privatiser le Clos du Petit Saint Thomas.
            </p>
          </Col>
          <Col span={12} className="hidden md:block">
            <div className="pl-12">
              <img
                className="w-full h-full object-cover"
                src={'/photos/housing/entree-arty.jpg'}
                alt={'Entrée de la villa arty'}
              ></img>
            </div>
          </Col>
          <Col span={24}>
            <Row className="justify-center" gutter={[16, { xs: 32, md: 0 }]}>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/people.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône nombre de personnes"
                />
                <br />
                <span>jusqu&apos;à 12 personnes</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/bed.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de lit"
                />
                <br />
                <span>
                  4 chambres
                  <br />2 canapés doubles convertibles
                </span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/shower.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de douche"
                />
                <br />
                <span>5 salles de bain</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/wifi.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de wifi"
                />
                <br />
                <span>wifi</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/sauna.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de sauna"
                />
                <br />
                <span>sauna</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/parking.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de parking"
                />
                <br />
                <span>parking gratuit</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/terrasse.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de terrasse"
                />
                <br />
                <span>terrasse</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/washing.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de lave-vaisselle"
                />
                <br />
                <span>électroménager</span>
              </Col>
            </Row>
          </Col>
          <Col span={24}>
            <LCSTHousingGallery images={artyImages} />
          </Col>
        </Row>
      </section>
      <section className="px-12 py-12 md:py-24 bg-[#f4f1ed]">
        <Row gutter={[0, { xs: 32, md: 48 }]}>
          <Col
            xs={{ span: 24, order: 2 }}
            md={{ span: 12, order: 2 }}
            lg={{ span: 12, order: 2 }}
            xl={{ span: 12, order: 2 }}
          >
            <h3 className="text-2xl uppercase pb-4 pl-6">
              L&apos;atelier d&apos;artistes
            </h3>
            <p className="text-justify pl-6">
              L&apos;Atelier d’Artistes est un ancien atelier de peintre
              aujourd’hui rénové, à louer tout au long de l&apos;année, classé 4
              étoiles. Il peut accueillir jusqu’à 6 personnes et bénéficie d’une
              entrée privative.
              <br />
              <br />
              Au rez-de-chaussée, deux belles pièces de vie vous accueillent: un
              salon douillet avec un canapé double convertible ainsi qu’une une
              grande verrière donnant sur le patio pour cuisiner et se réunir.
              Une salle de douche et son wc ainsi qu’une buanderie complètent
              l’équipement.
              <br />
              <br />
              Une suite spacieuse et une chambre double occupent l’étage.
              L’Atelier d’Artistes donne également sur le patio extérieur.
              <br />
              <br />
              L’Atelier d’Artistes (6 couchages) se réserve{' '}
              <span>seul ou avec</span> la Villa Arty (12 couchages) pour
              totalement privatiser le Clos du Petit Saint Thomas.
            </p>
          </Col>
          <Col span={12} className="hidden md:block">
            <div className="pr-12">
              <img
                className="w-full h-full object-cover hidden md:block"
                src={'/photos/housing/entree-artiste.jpg'}
                alt={'Entrée de la villa artiste'}
              ></img>
            </div>
          </Col>
          <Col xs={{ span: 24, order: 3 }} md={{ span: 24, order: 3 }}>
            <Row className="justify-center" gutter={[16, { xs: 32, md: 0 }]}>
              <Col className="text-center" xs={{ span: 8 }} md={{ span: 4 }}>
                <img
                  src={'/icons/people.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icone nombre de personnes"
                />
                <br />
                <span>jusqu&apos;à 6 personnes</span>
              </Col>
              <Col className="text-center" xs={{ span: 8 }} md={{ span: 3 }}>
                <img
                  src={'/icons/bed.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de lit"
                />
                <br />
                <span>
                  2 chambres
                  <br />1 canapé double convertible
                </span>
              </Col>
              <Col className="text-center" xs={{ span: 8 }} md={{ span: 3 }}>
                <img
                  src={'/icons/shower.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de douche"
                />
                <br />
                <span>2 salles de bain</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/wifi.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de wifi"
                />
                <br />
                <span>wifi</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/parking.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de parking"
                />
                <br />
                <span>parking gratuit</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/terrasse.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de terrasse"
                />
                <br />
                <span>terrasse</span>
              </Col>
              <Col className="text-center" xs={{ span: 6 }} md={{ span: 3 }}>
                <img
                  src={'/icons/washing.png'}
                  width={42.5}
                  height={42.5}
                  alt="Icône de lave-vaisselle"
                />
                <br />
                <span>électroménager</span>
              </Col>
            </Row>
          </Col>
          <Col
            xs={{ span: 24, order: 3 }}
            md={{ span: 24, order: 3 }}
            lg={{ span: 24, order: 3 }}
            xl={{ span: 24, order: 3 }}
          >
            <LCSTHousingGallery images={artisteImages} />
          </Col>
        </Row>
      </section>
      <section className="px-12 py-12 md:py-24">
        <Row gutter={[0, { xs: 16, md: 48 }]}>
          <Col xs={{ span: 24 }} md={{ span: 12 }}>
            <h3 className="text-2xl uppercase pb-4">Le patio</h3>
            <p className="text-justify pr-6">
              Cette cour intérieure de 80m2 et entièrement sans vis-à-vis vous
              amène à la détente et aux retrouvailles.
              <br />
              <br />
              Pavé et arboré, le Patio permet de se retrouver à l’extérieur pour
              déjeuner ou dîner, prendre le café ou lire un livre dans un havre
              de paix entouré d’agapanthes et d’hortensias. Le patio relie la
              Villa Arty et l’Atelier d’Artistes, on y entrevoit même le clocher
              de l’Eglise de la Garnache.
              <br />
              <br />
              Plancha électrique et brasero sont à votre disposition pour
              profiter de l’extérieur, ainsi qu&apos;une grande table de jardin
              idéale pour se réunir.
            </p>
          </Col>
          <Col span={12} className="hidden md:block">
            <div className="pl-12">
              <img
                className="w-full h-full object-cover hidden md:block"
                src={'/photos/housing/patio.png'}
                alt={'Le patio'}
              ></img>
            </div>
          </Col>
          <Col span={24}>
            <LCSTHousingGallery images={patioImages} />
          </Col>
        </Row>
      </section>
    </div>
  );
};

export default Housing;
