import { NextPage } from 'next';
import Image from 'next/image';
import {
  LPSTButton,
  LPSTImage,
  LPSTGallery,
  LPSTReview,
} from '../../components';
import { Col, Row } from 'antd';
import { Review } from '../../components/review/review';
import router from 'next/router';

export const Catering: NextPage = () => {
  const images = [
    {
      src: '/photos/catering/gallery-1.jpg',
      alt: 'Des amuses bouche',
    },
    {
      src: '/photos/catering/gallery-2.jpg',
      alt: 'Des amuse bouche',
    },
    {
      src: '/photos/catering/gallery-3.jpg',
      alt: 'Des légumes',
    },
    {
      src: '/photos/catering/gallery-4.jpg',
      alt: 'Du champagne billecart-salmon',
    },
    {
      src: '/photos/catering/gallery-5.jpg',
      alt: 'Un buffet',
    },
    {
      src: '/photos/catering/gallery-6.jpg',
      alt: 'Un infusions de plantes aromatiques',
    },
  ];

  const reviews: Review[] = [
    {
      content:
        'Merci à toute l’équipe du Petit Saint-Thomas d’avoir contribué à rendre ce moment exceptionnel ! Les invités ont TOUS fait les louanges de votre travail, aussi bien pour la qualité de ce qu’il y avait dans l’assiette que pour celle de votre service, humain et sincère.',
      user: 'Clothilde & Denis',
    },
    {
      content: `Depuis plusieurs années j’ai un immense plaisir à proposer les services du petit saint thomas à mes clients. Chaque collaboration se scelle par un franc succès et une pleine satisfaction de mes clients qui tombent complètement sous le charme de la cuisine de David et des précieux conseils de Magali. Choisir le Petit St Thomas pour votre évènement est la garantie d'offrir à vos invités un moment unique.`,
      user: `Gwendoline Rondeau, wedding planneur agence So’Happy Events`,
    },
    {
      content: `Un immense merci pour avoir si bien régalé nos papilles ! Nous avons eu que de bons retours et c’était un vrai plaisir pour nous. Merci pour la qualité de vos mets et un grand merci pour votre gentillesse. On s’est senti entre de bonnes mains, nous avions totalement confiance.
      `,
      user: 'Aurore & Yohann',
    },
  ];

  return (
    <>
      {/* Mobile h1 (the decorative desktop h1 below is hidden under lg). */}
      <h1 className="sr-only lg:hidden">
        Traiteur mariage et événementiel en Vendée — Le Petit Saint Thomas
      </h1>
      <section className="flex items-center justify-center relative">
        {/* Banner = LCP: next/image (priority) replaces the CSS background +
            the invisible duplicate-fetch spacer. */}
        <Image
          src="/photos/catering/banner.jpg"
          alt="Buffet de mariage préparé par le traiteur Le Petit Saint Thomas"
          width={1271}
          height={720}
          priority
          sizes="100vw"
          className="w-full h-auto object-cover"
        />
        <Row className="flex flex-col text-center gap-2 absolute uppercase text-white [&>*]:font-semibold text-lg">
          <span>traiteur mariage</span>
          <span>évènements pour particuliers</span>
          <span>réceptions d&apos;entreprises</span>
          <span>plats à emporter</span>
        </Row>
      </section>
      <section className="hidden lg:flex items-center bg-primary -mx-[100%] -mt-64 h-96">
        <h1 className="text-7xl -mb-32 ml-[34%] !font-goudy text-white z-50">
          Prestations traiteur
        </h1>
      </section>
      <Row className="p-12 bg-neutral-grey" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/catering/champagne.png"
              alt="Une coupe de champagne"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Un traiteur sur mesure pour votre MARIAGE
            </h3>
            <p>
              Vin d’honneur, repas, cocktail, soirée, retour de noces, boissons,
              conseils, organisation et coordination… Nous nous occupons de tout
              pour faire de votre journée un moment inoubliable. Notre offre
              100% sur mesure est unique à votre mariage et composée pour vous,
              avec vous.
            </p>
            <LPSTButton
              type="primary"
              onClick={() =>
                router.push({
                  pathname: '/booking',
                  query: {
                    type: 'catering',
                  },
                })
              }
            >
              Demande d&apos;information
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <section className="hidden lg:block">
        <LPSTReview reviews={reviews} />
      </section>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/catering/wedding-table.png"
              alt="Une table de mariage"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Évènements <br />
              pour particuliers
            </h3>
            <p>
              Anniversaire, baptême, évènement… Nous vous accompagnons dans
              votre projet en déterminant le réceptif qui répond le mieux à vos
              attentes, selon le budget et sur le lieu de votre choix.
            </p>
            <LPSTButton
              type="primary"
              onClick={() =>
                router.push({
                  pathname: '/booking',
                  query: {
                    type: 'catering',
                  },
                })
              }
            >
              Demande d&apos;informations
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12 bg-neutral-grey" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={12}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/catering/appetizer.png"
              alt="Des amuses bouches"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={12}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Réceptions d&apos;entreprise
              <br />
              pour professionnels
            </h3>
            <p>
              Nous vous accompagnons du petit déjeuner à la soirée en fonction
              de vos besoins et envies. Nous vous apportons une solution globale
              pour garantir une réception de qualité.
            </p>
            <LPSTButton
              type="primary"
              onClick={() =>
                router.push({
                  pathname: '/booking',
                  query: {
                    type: 'catering',
                  },
                })
              }
            >
              Demande d&apos;informations
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <Row className="p-12" gutter={[{ xs: 0 }, { xs: 32, md: 32 }]}>
        <Col xs={{ span: 24, order: 1 }} lg={{ span: 12, order: 2 }}>
          <div className="flex items-center justify-center">
            <LPSTImage
              className="max-w-xs max-h-xs"
              src="/photos/catering/dish.png"
              alt="Des plats à emporter"
            />
          </div>
        </Col>
        <Col xs={{ span: 24, order: 2 }} lg={{ span: 12, order: 1 }}>
          <div className="flex flex-col gap-4 text-center items-center justify-center">
            <h3 className="text-3xl">
              Plats à
              <br />
              EMPORTER
            </h3>
            <p>
              Le Petit Saint Thomas propose également des plats à emporter
              élaborés sous forme de cocottes individuelles déjà dressées.
              Faciles à réchauffer au four et à déguster où que vous soyez !
            </p>
            <span>
              <span className="text-primary font-medium">
                Disponible uniquement sur réservation
              </span>
              <br />
              par téléphone au
              <LPSTButton
                type="link"
                className="hover:[&_span]:text-black [&_span]:text-black  h-auto leading-tight p-1"
                href="tel:+330251490599"
              >
                02 51 49 05 99
              </LPSTButton>
              ou par mail
              <LPSTButton
                type="link"
                className="hover:[&_span]:text-black [&_span]:text-black [&_span]:first-letter:lowercase h-auto leading-tight p-1"
                href="mailto:reservationssaintthomas@gmail.com
                "
              >
                reservationssaintthomas@gmail.com
              </LPSTButton>
            </span>
            <LPSTButton
              className="h-auto"
              type="primary"
              onClick={() => router.push('/takeaway')}
            >
              Consulter la carte <br />
              plats à emporter
            </LPSTButton>
          </div>
        </Col>
      </Row>
      <section className="block lg:hidden">
        <LPSTReview reviews={reviews} />
      </section>
      <LPSTGallery images={images} />
      <section className="flex items-center justify-center relative bg-catering-footer bg-center bg-cover">
        {/* Ugly find a work around to set the background image heigth without loading the image and make it transparent */}
        <LPSTImage
          src="/photos/catering/footer.jpg"
          alt="Salle de mariage"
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

export default Catering;
