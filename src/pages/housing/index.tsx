import { NextPage } from 'next';
import Image from 'next/image';
import { LPSTButton, LPSTGallery, LPSTImage } from '../../components';
import { Card, Col, Row } from 'antd';
import { CleaningIcon } from '../../components/icons/cleaning';
import { CoffeeIcon } from '../../components/icons/coffee';
import { DeliveryIcon } from '../../components/icons/delivery';
import { EucalyptusIcon } from '../../components/icons/eucalyptus';
import { WineIcon } from '../../components/icons/wine';
import { StarIcon } from '../../components/icons/star';

export const Housing: NextPage = () => {
  const images = [
    {
      src: '/photos/housing/gallery-1.jpg',
      alt: 'Salon',
    },
    {
      src: '/photos/housing/gallery-2.jpg',
      alt: 'Papier peint',
    },
    {
      src: '/photos/housing/gallery-3.jpg',
      alt: 'Chambre avec baignoire',
    },
    {
      src: '/photos/housing/gallery-4.jpg',
      alt: 'Feu de cheminée',
    },
    {
      src: '/photos/housing/gallery-5.jpg',
      alt: 'Cuisine',
    },
    {
      src: '/photos/housing/gallery-6.jpg',
      alt: 'Chambre avec lit double',
    },
  ];

  return (
    <>
      <h1 className="sr-only">
        Les hébergements du Clos du Petit Saint Thomas à La Garnache
      </h1>
      <section className="flex items-center justify-center relative">
        {/* Banner = LCP: next/image (priority) replaces the CSS background +
            the invisible duplicate-fetch spacer. */}
        <Image
          src="/photos/housing/banner.jpg"
          alt="Le Clos du Petit Saint Thomas, hébergements à La Garnache"
          width={1271}
          height={720}
          priority
          sizes="100vw"
          className="w-full h-auto object-cover"
        />
        <Row className="flex flex-col text-center gap-2 absolute uppercase text-white [&>*]:font-semibold text-lg">
          <LPSTImage
            src="/logos/logo-white-clos.svg"
            alt="Le Clos du Petit Saint Thomas"
          ></LPSTImage>
        </Row>
      </section>
      <section className="hidden lg:flex items-center bg-[#d1c6b9] -mx-[100%] -mt-64 h-96"></section>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 24, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Location et Privatisation de Villa,
              <br />à La Garnache en Vendée
            </h3>
            <p>
              Niché au cœur du bourg historique de la Garnache, sur la bande
              rétro-littorale vendéenne, le Clos du Petit Saint Thomas vous
              accueille dans un cadre intimiste et haut de gamme de plus de
              400m2.
              <br />
              <br />
              Les deux bâtisses et leur patio du XVIIème siècle sans vis-à-vis
              ont été entièrement refaits par deux architectes locaux pour
              refléter l’équilibre entre charme d’antan et confort moderne à la
              décoration artistique. Besoin d&apos;un lieu privé pour se
              retrouver ?
            </p>
            <LPSTButton type="default">Découvrir nos Villas</LPSTButton>
          </div>
        </Col>
      </Row>
      <Row
        className="p-12 bg-[#d1c6b9] gap-8 items-center justify-center"
        gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}
      >
        <Col
          className="hidden lg:block"
          xs={{ span: 24, order: 1 }}
          lg={{ span: 24, order: 1 }}
        >
          <div className="flex items-center justify-center">
            <LPSTImage src="/logos/logo-white-clos.svg" alt="logo"></LPSTImage>
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 7, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <Card
              className="rounded-none"
              cover={
                <LPSTImage alt="La Villa Arty" src="/photos/housing/arty.jpg" />
              }
            >
              <h3 className="text-2xl">La Villa Arty</h3>
              <p>
                190m²
                <br />
                12 couchages
                <br />
                5 salles de bain
                <br />1 sauna
              </p>
            </Card>
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 7, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <Card
              className="rounded-none"
              cover={
                <LPSTImage
                  alt="L'Atelier d'Artistes"
                  src="/photos/housing/artistes.jpg"
                />
              }
            >
              <h3 className="text-2xl">L&apos;Atelier d&apos;Artistes</h3>
              <p>
                110m²
                <br />
                6 couchages
                <br />
                2 salles de bain
                <br />1 grande verrière
              </p>
            </Card>
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 7, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <Card
              className="rounded-none"
              cover={
                <LPSTImage alt="Le Patio" src="/photos/housing/patio.jpg" />
              }
            >
              <h3 className="text-2xl">Le Patio</h3>
              <p>
                120m²
                <br />
                Aucun vis-à-vis
                <br />
                Terrasse extérieure
                <br />
                Jardin arboré
              </p>
            </Card>
          </div>
        </Col>
      </Row>
      <section className="pt-12">
        <Row
          className="border-none border border-[#d1c6b9] lg:border-solid p-0 lg:p-4"
          gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}
        >
          <Col xs={{ span: 24, order: 1 }} lg={{ span: 24, order: 1 }}>
            <div className="flex flex-col gap-4 text-center items-center justify-center">
              <h3 className="text-3xl">Nos Services</h3>
              <p>
                Être comme à l&apos;hôtel tout en se sentant chez soi. Posez vos
                valises et profitez. La maison est entièrement équipée.
                <br />
                Nous vous proposons également de nombreux services sur mesure
                pour que ce moment passé au Clos du Petit Saint Thomas soit une
                véritable expérience.
              </p>
            </div>
          </Col>
          <Col xs={{ span: 12, order: 1 }} lg={{ span: 8, order: 1 }}>
            <div className="flex flex-col gap-4 text-center items-center justify-center">
              <StarIcon />
              <p>
                Paking, wifi, équipement éléctroménager haut de gamme, linge de
                lit et de toilette
              </p>
            </div>
          </Col>
          <Col xs={{ span: 12, order: 1 }} lg={{ span: 8, order: 1 }}>
            <div className="flex flex-col gap-4 text-center items-center justify-center">
              <CoffeeIcon />
              <p>Les petits-déjeuners fait-maison par Le Petit Saint Thomas</p>
            </div>
          </Col>
          <Col xs={{ span: 12, order: 1 }} lg={{ span: 8, order: 1 }}>
            <div className="flex flex-col gap-4 text-center items-center justify-center">
              <WineIcon />
              <p>
                Les soirées dégustations de vin sur place et/ou les bons petits
                plats à emporter du Petit Saint Thomas
              </p>
            </div>
          </Col>
          <Col xs={{ span: 12, order: 1 }} lg={{ span: 8, order: 1 }}>
            <div className="flex flex-col gap-4 text-center items-center justify-center">
              <EucalyptusIcon />
              <p>
                Les services d&apos;un chauffeur, d&apos;un professeur de yoga,
                d&apos;une masseuse...
              </p>
            </div>
          </Col>
          <Col xs={{ span: 12, order: 1 }} lg={{ span: 8, order: 1 }}>
            <div className="flex flex-col gap-4 text-center items-center justify-center">
              <CleaningIcon />
              <p>Un ménage supplémentaire sur les séjours longs</p>
            </div>
          </Col>
          <Col xs={{ span: 12, order: 1 }} lg={{ span: 8, order: 1 }}>
            <div className="flex flex-col gap-4 text-center items-center justify-center">
              <DeliveryIcon />
              <p>La livraison de vos courses avant votre arrivée</p>
            </div>
          </Col>
        </Row>
      </section>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/housing/champagne.jpg"
              alt="Villa"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Privatisation
              <br />
              de l&apos;ensemble du Clos
            </h3>
            <p>
              Besoin d&apos;un lieu privé pour se retrouver ?
              <br />
              Le Clos, La Villa Arty et l&apos;Atelier d&apos;Artistes se
              privatisent aussi pour vos évènements, avec ou sans couchage.
              Réunions de famille, week-end entre amis, marige en petit comité,
              séminaire d&apos;entreprises, shooting photo; nous serions heureux
              de vous accueillir pour vos évènements privés ou professionnels.
            </p>
            <span className="text-sm font-barlow">
              <span className="text-primary font-semibold">
                Sur réservation
              </span>
              <br />
              au
              <LPSTButton
                type="link"
                className="[&_span]:text-black hover:[&_span]:text-primary h-auto leading-tight font-semibold p-0 px-1"
                href="tel:+330251490599"
              >
                02 51 49 05 99
              </LPSTButton>
              ou par mail à
              <LPSTButton
                type="link"
                className="[&_span]:first-letter:lowercase [&_span]:text-black hover:[&_span]:text-primary h-auto font-semibold p-0 pl-1"
                href="mailto:reservationssaintthomas@gmail.com"
              >
                reservationssaintthomas@gmail.com
              </LPSTButton>
            </span>
          </div>
        </Col>
      </Row>
      <LPSTGallery images={images} />
      <section className="flex items-center justify-center relative bg-housing-footer bg-center bg-cover">
        <div className="min-h-[239px] lg:min-h-[377px] md:min-h-[377px]"></div>
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton
            type="default"
            className="h-auto bg-transparent text-white"
            href="mailto:contact@lepetitsaintthomas.com"
          >
            Je réserve en direct
          </LPSTButton>
        </div>
      </section>
    </>
  );
};

export default Housing;
