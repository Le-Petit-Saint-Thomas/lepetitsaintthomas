import { NextPage } from 'next';
import { LCSTImage } from '../components';
import { Col, Divider, Row } from 'antd';
import Link from 'next/link';
//import { useRouter } from 'next/router';

export const Home: NextPage = () => {
  //const router = useRouter();

  return (
    <>
      {/* Create a component for banner */}
      <section className="flex items-center justify-center relative bg-home-banner bg-center bg-cover">
        {/* Ugly find a work around to set the background image heigth without loading the image and make it transparent */}
        <LCSTImage
          src="/photos/home/banner.jpg"
          alt="Chambre"
          preview={false}
          className="opacity-0  max-h-[400px]"
        ></LCSTImage>
      </section>
      <section className="px-16 py-16">
        <Row className="flex bg-primary text-black px-16 py-8">
          <Row className="my-4"></Row>
          <Row gutter={[64, 32]}>
            <Col xs={{ span: 24 }} md={{ span: 12 }}>
              <h3 className="uppercase md:text-2xl mb-4">
                Bienvenue
                <br />
                <span className="uppercase text-sm md:text-lg mb-2">
                  au clos du petit saint thomas !
                </span>
              </h3>
              <p className="text-justify">
                Professionnels de la restauration depuis 30 ans, Magali et David
                Bourmaud se lancent dans l’aventure de l’hôtellerie dans le
                village de la Garnache, là où se trouve déjà leur restaurant
                traiteur.
                <br />
                <br />
                Passionnés par leur métier de restaurateurs, tout autant que par
                l’art et l’histoire, ils souhaitent transmettre leur amour du
                partage auprès de leurs hôtes en ouvrant à la réservation le
                Clos du Petit Saint Thomas.
                <br />
                <br />
                Véritable offre haut de gamme, pensée comme un hôtel privé, ils
                souhaitent offrir des prestations hôtelières tout en laissant la
                possibilité aux hôtes d’être indépendants et de profiter
                pleinement de tous les espaces et services proposés.
                <br />
                <br />
                <span className="font-bold italic">
                  “Sentez-vous comme chez vous, nous espérons vous transmettre
                  notre amour du partage dans ce lieu unique.“
                </span>
                <br />
                <br />
                <span className="float-right text-black">Magali & David</span>
              </p>
            </Col>
            <Col xs={{ span: 24 }} md={{ span: 12 }}>
              <LCSTImage
                src="/photos/home/owners.jpg"
                alt="David et Magali"
              ></LCSTImage>
            </Col>
          </Row>
        </Row>
      </section>
      <Row className="px-16 pb-16">
        <Col className="md:pr-12" xs={{ span: 24 }} md={{ span: 12 }}>
          <Divider className="border-black mt-0 md:my-12" />
          <Row>
            <h3 className="text-xl">hébergements</h3>
            <p className="text-justify">
              <span className="text-base">
                Un lieu pour se reposer, se retrouver, célébrer.
              </span>
              <br />
              <br />
              Niché au cœur du bourg historique de la Garnache, sur la bande
              rétro-littorale vendéenne, le Clos du Petit Saint Thomas vous
              accueille dans un cadre intimiste et haut de gamme de plus de
              400m2, classé meublé de tourisme 4*.
              <br />
              <br />
              Les deux bâtisses et leur patio du XVIIème siècle sans vis-à-vis
              ont été entièrement refaits par deux architectes locaux pour
              refléter l’équilibre entre charme d’antan et confort moderne à la
              décoration artistique.
              <br />
              <br />
              <Link
                href="/housing"
                className="float-right text-black hover:text-primary not-italic underline hover:decoration-primary hover:underline"
              >
                Voir plus
              </Link>
            </p>
            <LCSTImage
              src="/photos/home/room.jpg"
              alt="Une chambre du clos"
            ></LCSTImage>
          </Row>
          <Divider className="border-black my-12" />
          <Row>
            <h3 className="text-xl">privatisation</h3>
            <p className="text-justify">
              <span className="text-base">
                Besoin d’un lieu privé pour se retrouver ?
              </span>
              <br />
              <br />
              Le Clos du Petit Saint Thomas, la Villa Arty et l’Atelier
              d’Artistes se privatisent aussi pour vos évènements, avec ou sans
              couchage.
              <br />
              <br />
              Réunions de famille, week-end entre amis, mariage en petit comité,
              séminaires d’entreprises, shooting photo ; nous serions heureux de
              vous accueillir pour vos évènements privés ou professionnels.
              <br />
              <br />
              <Link
                href="/privatisation"
                className="float-right text-black hover:text-primary not-italic underline hover:decoration-primary hover:underline"
              >
                Voir plus
              </Link>
            </p>
            <LCSTImage
              src="/photos/home/table.jpg"
              alt="Table dressée"
            ></LCSTImage>
          </Row>
        </Col>
        <Col className="md:pt-64 md:pl-12" xs={{ span: 24 }} md={{ span: 12 }}>
          <Divider className="border-black my-12" />
          <Row>
            <h3 className="text-xl">services</h3>
            <p className="text-justify">
              <span className="text-base">
                Être comme à l&apos;hôtel tout en se sentant chez soi.
              </span>
              <br />
              <br />
              Posez vos valises et profitez. La maison est entièrement équipée
              (sauna, linge de maison et de toilette, électroménager, wifi...).
              <br />
              <br />
              ​Nous vous proposons également de nombreux services sur mesure
              pour que ce moment passé au Clos du Petit Saint Thomas soit une
              véritable expérience.
              <br />
              <br />
              <Link
                href="/service"
                className="float-right text-black hover:text-primary not-italic underline hover:decoration-primary hover:underline"
              >
                Voir plus
              </Link>
            </p>
            <LCSTImage src="/photos/home/sauna.jpg" alt="Sauna"></LCSTImage>
          </Row>
          <Divider className="border-black my-12" />
          <Row>
            <h3 className="text-xl">contact & tarifs</h3>
            <p className="text-justify">
              <span className="text-base">Vous souhaitez en savoir plus ?</span>
              <br />
              <br />
              Consultez nos tarifs et réservez directement sur notre site. Une
              question ? N’hésitez pas à nous contacter.
              <br />
              <br />
              <Link
                href="/contact"
                className="float-right text-black hover:text-primary not-italic underline hover:decoration-primary hover:underline"
              >
                Voir plus
              </Link>
            </p>
            <LCSTImage
              src="/photos/home/phone.jpg"
              alt="David et Magali"
            ></LCSTImage>
          </Row>
        </Col>
      </Row>
      <Row className="bg-[#42462F] flex text-white align-center justify-center text-center p-4">
        <h3 className="uppercase m-4">Une situation géographique idéale</h3>
        <p className="font-goudy m-4 px-16">
          Le Clos du Petit Saint Thomas est situé en plein bourg de la Garnache,
          dans une rue tranquille et sans vis à vis.{` `}
          <span className="font-bold!">
            Toutes les commodités sont accessibles à pieds
          </span>
          :<br />
          supermarché, boulangerie, pharmacie, restaurant, banque, fleuriste,
          tabac, bureau de poste...
          <br /> <br />
          Pour une session shopping, la ville de Challans se relie en 5 minutes
          en voiture, celle de Nantes en 45 minutes.
          <br /> <br />
          L’accès à la mer est facile : la plage la plus proche est Saint Jean
          de Monts, à seulement 20 minutes en voiture. Le port de Saint Gilles
          Croix de Vie est à 25 minutes. L’île de Noirmoutier et son fameux
          passage du Gois sont à 30 minutes de route et la baie des Sables
          d’Olonne se trouve à 1 heure.
          <br /> <br />
          Si vous aimez plutôt l’histoire et la verdure ; sachez que le parc du
          Puy du Fou est à 1h, et que la ville de la Garnache est d’un côté
          bordée par le Marais Breton Vendéen, et de l’autre par le bocage avec
          ses prairies et forêts.
        </p>
      </Row>
    </>
  );
};

export default Home;
