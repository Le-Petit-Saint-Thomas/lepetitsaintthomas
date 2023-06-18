import { Row, Col } from 'antd';
import { NextPage } from 'next';
import { LPSTButton, LPSTCarousel, LPSTImage } from '../../components';

export const Restaurant: NextPage = () => {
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
          <LPSTButton type="primary" className="h-auto">
            Réservé une table <br /> au restaurant
          </LPSTButton>
        </div>
      </section>
      <Row className="p-12 bg-neutral-grey">
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <LPSTCarousel
            items={[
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
            ]}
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
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/about/catering.png"
              alt=""
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={12}>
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
            <LPSTButton type="link">En savoir plus</LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12">
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/about/sarah.png"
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
            <LPSTButton type="link">En savoir plus</LPSTButton>
            <LPSTButton type="primary" className="h-auto !border-2">
              Réserver une table <br /> au bar à vins
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12">
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/about/villa.png"
              alt="Villa"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 1 }} lg={12}>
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
            <LPSTButton type="link">Bientôt disponible</LPSTButton>
          </div>
        </Col>
      </Row>
    </>
  );
};

export default Restaurant;
