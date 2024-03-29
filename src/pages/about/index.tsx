import { NextPage } from 'next';
import {
  LPSTButton,
  LPSTImage,
  LPSTGallery,
  LPSTPlayer,
} from '../../components';
import { Carousel, Col, Row } from 'antd';
import router from 'next/router';

export const About: NextPage = () => {
  const images = [
    {
      src: '/photos/about/gallery-1.jpg',
      alt: 'Vu extérieur',
    },
    {
      src: '/photos/about/gallery-2.jpg',
      alt: 'Une amuse bouche',
    },
    {
      src: '/photos/about/gallery-3.jpg',
      alt: 'Une maraîchère avec le chef Davide Bourmaud',
    },
    {
      src: '/photos/about/gallery-4.jpg',
      alt: 'Guide michelin',
    },
    {
      src: '/photos/about/gallery-5.jpg',
      alt: 'Des aromates',
    },
    {
      src: '/photos/about/gallery-6.jpg',
      alt: 'Un dessert',
    },
  ];

  return (
    <>
      <LPSTPlayer url="https://vimeo.com/manage/videos/889809418" />
      <section className="hidden lg:flex items-center bg-primary -mx-[100%] -mt-64 h-96">
        <h1 className="text-7xl -mb-16 ml-[33%] !font-goudy text-white z-50">
          À propos...
        </h1>
      </section>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 1 }}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/about/david-magali.png"
              alt="David et Magali"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 2 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">Magali & David Bourmaud</h3>
            <p>
              Ces deux passionnés se sont rencontrés sur les bancs de l’école
              hôtelière et ne se sont plus jamais quittés. Après avoir affûté
              leur savoir faire de la Normandie à la Côte d’Azur, ils reviennent
              dans leur région natale et reprennent le Petit Saint Thomas en
              2001. Amoureux de leur métier, ils partagent autour d’eux les
              valeurs qui leur sont chères : le travail des bons et beaux
              produits, sublimés par un accueil chaleureux et professionnel.
            </p>
            <LPSTImage
              src="/photos/about/asso-maitre-restaurateur.png"
              alt="Association maîtres restaurateurs"
              width={192}
            ></LPSTImage>
          </div>
        </Col>
      </Row>
      <Row className="p-12 bg-neutral-grey" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/about/catering.png"
              alt="Une table lors d'un évènement extérieur"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Des engagements
              <br />
              dans l&apos;assiette !
            </h3>
            <p className="font-medium [&>*]:font-medium text-primary">
              Nos engagements :<br />
              <span className="text-black">
                sur-mesure, fait-maison et produits de saison qualitatifs.
              </span>
            </p>
            <p>
              Les démarches qualitatives et éco-responsables que nous avons
              choisies nous poussent à sourcer un maximum de produits
              localement, dont la plupart sont en agriculture biologique. Nos
              mots d’ordre : travailler des produits bruts et tous élaborés
              “maison”. Nous sommes d’ailleurs certifiés Maître Restaurateur de
              Vendée.
            </p>
          </div>
        </Col>
      </Row>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 1 }}>
          <Carousel autoplay dots={false}>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/aurelien.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/cricri.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/freddy.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/gerald.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/helene.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/louise.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/nancy.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/nicolas.jpg"
                alt="Un fournisseur"
              />
            </div>
            <div className="flex items-center justify-center">
              <LPSTImage
                height={300}
                className="max-w-xs max-h-xs"
                src="/photos/about/sophie.jpg"
                alt="Un fournisseur"
              />
            </div>
          </Carousel>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 2 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center [&_*>span]:font-medium">
            <h3 className="text-3xl">
              Nos producteurs d&apos;exception,
              <br />
              en circuit court
            </h3>
            <p className="text-left">
              <span>
                Pour tenir ces engagements, nous bénéficions du soutien de :
              </span>
              <br />
              <br />
              <ul>
                <li>
                  <span>Fruits et légumes bio : </span>
                  Louise Maté et Yannick Allouin
                </li>
                <li>
                  <span>Cueillette sauvage : </span>
                  Cricri des Bois
                </li>
                <li>
                  <span>Plantes aromatiques : </span>
                  Nancy Michaud
                </li>
                <li>
                  <span>Viande : </span>Sophie et Adrien Choblet, Ludovic
                  Forest, Nicolas Rabiller
                </li>
                <li>
                  <span>Homard et poulpes : </span>
                  Freddy Pineau
                </li>
                <li>
                  <span>Huîtres : </span>Aurélien Péaud
                </li>
              </ul>
              Et bien d’autres...
            </p>
          </div>
        </Col>
      </Row>
      <Row className="p-12 bg-neutral-grey" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24 }} lg={{ span: 12 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Découvrir
              <br />
              nos recettes vidéo
            </h3>
            <p>
              Devenez votre propre chef à domicile en retrouvant ici toutes nos
              vidéos filmées en partenariat avec
              <span className="font-medium"> Cooking University</span>
            </p>
            <LPSTButton type="primary" onClick={() => router.push('/video')}>
              Voir les vidéos
            </LPSTButton>
          </div>
        </Col>
        <Col xs={{ span: 24 }} lg={{ span: 12 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">On parle de nous</h3>
            <p>
              Découvrez toutes les parutions presse, télévisuelles et radio du
              Petit Saint Thomas
            </p>
            <LPSTButton type="primary" onClick={() => router.push('/press')}>
              Voir les parutions
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <LPSTGallery images={images} />
      <section className="flex items-center justify-center relative bg-about-footer bg-center bg-cover">
        {/* Ugly find a work around to set the background image heigth without loading the image and make it transparent */}
        <LPSTImage
          src="/photos/about/footer.jpg"
          alt="Bannière maitre restaurateur"
          preview={false}
          className="opacity-0 max-h-[377px]"
        ></LPSTImage>
        <div className="flex flex-row gap-2 absolute">
          <LPSTButton
            type="default"
            className="h-auto bg-transparent text-white"
            href="mailto:contact@lepetitsaintthomas.com"
          >
            Nous contacter
          </LPSTButton>
        </div>
      </section>
    </>
  );
};

export default About;
