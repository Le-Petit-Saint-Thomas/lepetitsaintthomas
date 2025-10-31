import { Col, Divider, Row } from 'antd';
import { NextPage } from 'next';
import { LCSTButton, LCSTGalleryImage } from '../../components';

export const Service: NextPage = () => {
  const serviceIncludedImages: LCSTGalleryImage[] = [
    {
      src: '/photos/service/shower.jpg',
      alt: 'Douche',
    },
    {
      src: '/photos/service/sink.jpg',
      alt: 'Lavabo',
    },
    {
      src: '/photos/service/kitchen.jpg',
      alt: 'Cuisine',
    },
    {
      src: '/photos/service/table.jpg',
      alt: 'Table',
    },
  ];

  const serviceOptionalImages: LCSTGalleryImage[] = [
    {
      src: '/photos/service/breakfast.png',
      alt: 'Petit-déjeuner',
    },
    {
      src: '/photos/service/massage.jpg',
      alt: 'Massage',
    },
    {
      src: '/photos/service/wine.jpg',
      alt: 'Vin',
    },
    {
      src: '/photos/service/grocery.jpg',
      alt: 'grocery',
    },
  ];

  const goodAddressImages: LCSTGalleryImage[] = [
    {
      src: '/photos/service/puy-fou.png',
      alt: 'Le puy du fou',
    },
    {
      src: '/photos/service/gois.png',
      alt: 'Le passage du gois',
    },
    {
      src: '/photos/service/sea.jpg',
      alt: "L'océan",
    },
  ];

  return (
    <>
      <section className="px-12 pb-12 md:p-12">
        <Row className="md:pb-12">
          <Col className="py-12 md:pl-12 pr-6" span={18}>
            <h3 className="uppercase pb-4 text-2xl">Nos services inclus</h3>
            <p className="text-justify">
              Afin de faciliter votre installation et votre séjour, vous
              trouverez dès votre arrivée des lits faits, ainsi que des
              serviettes de bain, shampooing et gel douche éco-responsables à
              disposition. Nous vous fournissons également torchons et
              vaisselle. Sur les séjours de 10 jours ou plus, nous incluons un
              service de ménage pour changer le linge de lit et les serviettes.
              <br />
              <br />
              Vous trouverez également tout ce qu’il vous faut côté
              électroménager, ainsi qu’une cuisine entièrement équipée. Nous
              vous laissons également à disposition quelques vélos.
            </p>
          </Col>
          <Col className="pt-12" span={6}>
            <Divider
              className="!border-black h-[100%] ms-[55%] top-0"
              type="vertical"
            />
          </Col>
          <Col span={24}>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4 gap-6">
              {serviceIncludedImages.map((image, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={index}
                  className="w-full h-full object-cover"
                  src={image.src}
                  alt={image.alt}
                />
              ))}
            </div>
          </Col>
        </Row>
        <Row>
          <Col
            className="py-12 md:pl-12 pr-6"
            xs={{ span: 18, order: 2 }}
            lg={{ span: 18, order: 2 }}
            md={{ span: 18, order: 2 }}
          >
            <h3 className="uppercase pb-4 text-2xl">
              Nos services en supplément
            </h3>
            <p>
              Afin de faire de votre séjour une véritable expérience, nous vous
              proposons également de nombreuses prestations en supplément. Vous
              pouvez les réserver avant ou pendant votre séjour. Contactez-nous
              ou contactez nos prestataires partenaires directement pour toute
              demande.
            </p>
            <ul className="[&>li]:uppercase [&>li]:pt-4 font-bold">
              <li>
                Panier petit-déjeuner 100% MAISON
                <br />
                <span className="normal-case">
                  par le Petit Saint Thomas - commande avant 10h la veille
                  12,00€ par personne en version sucré / 19,00€ par personne en
                  version sucré + salé
                  <br />
                </span>
              </li>
              <li>
                APERITIFS, REPAS À EMPORTER, GRILLADES 100% MAISON
                <br />
                <span className="normal-case">
                  par le Restaurant le Petit Saint Thomas - commande avant 12h
                  la veille
                  <br />
                </span>
              </li>
              <li>
                Livraison d’un panier de courses
                <br />
                <span className="normal-case">
                  avant votre arrivée - sur commande préalable
                </span>
              </li>
              <li>
                Dégustation de vin
                <br />
                <span className="normal-case">
                  créée sur mesure, animée par une professionnelle / contacter
                  Sarah au 07 87 07 95 09
                  <br />à partir de 30,00€ par personne
                </span>
              </li>
              <li>
                Coaching sportif
                <br />
                <span className="normal-case">
                  en solo ou en groupe / contacter Layla au 06 48 28 57 82
                  <br />
                  1h : 55,00€ pour un groupe d’au moins 2 personnes
                </span>
              </li>
              <li>
                Massage a domicile
                <br />
                <span className="normal-case">
                  réalisée par une professionnelle / contacter Laurence au 06 75
                  74 72 20
                  <br />
                  1h (corps entier) : 65,00€
                </span>
              </li>
              <li>
                Chauffeur VTC
                <br />
                <span className="normal-case">
                  contacter JC au 07 85 50 57 33
                </span>
              </li>
            </ul>
            <LCSTButton href="/service/all">Voir plus de détails</LCSTButton>
          </Col>
          <Col
            className="pt-12"
            xs={{ span: 6, order: 1 }}
            lg={{ span: 6, order: 1 }}
            md={{ span: 6, order: 1 }}
          >
            <Divider
              className="!border-black h-[100%] ms-[45%] top-0"
              type="vertical"
            />
          </Col>
          <Col
            xs={{ span: 24, order: 2 }}
            lg={{ span: 24, order: 2 }}
            md={{ span: 24, order: 2 }}
          >
            {/**
             * @todo: create a component for this
             */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4 gap-6">
              {serviceOptionalImages.map((image, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={index}
                  className="w-full h-full object-cover"
                  src={image.src}
                  alt={image.alt}
                />
              ))}
            </div>
          </Col>
        </Row>
      </section>
      <section className="bg-primary p-12">
        <Row className="justify-center items-center" gutter={[0, 16]}>
          <h3 className="text-2xl">Nos bonnes adresses</h3>
          <p>
            Nous sommes ravis de partager avec vous nos coups de cœur dans la
            région de La Garnache et ses alentours. Nichée entre Nantes,
            Challans et Noirmoutier, notre belle contrée regorge de trésors à
            découvrir.
            <br />
            <br />
            Pour vous aider à profiter pleinement de votre séjour, nous avons
            rassemblé nos meilleures adresses : restaurants savoureux, boutiques
            charmantes, musées passionnants, bars conviviaux, activités variées
            et balades pittoresques.
            <br />
            <br />
            Nous vous invitons à suivre notre page @leclosdupetitsaintthomas sur{' '}
            <span>Mapstr</span>. Vous y trouverez toutes nos recommandations
            géolocalisées pour explorer facilement les pépites de notre région.
            Que vous soyez gourmand, amateur d&apos;histoire, amoureux de la
            nature ou simplement curieux, notre sélection sur Mapstr vous
            guidera vers des expériences authentiques qui rendront votre séjour
            mémorable !
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 gap-6 md:px-16 md:py-6">
            {goodAddressImages.map((image, index) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={index}
                // Hide third image on small devices
                className={`w-full h-full object-cover ${index === 2 ? 'hidden sm:block' : ''}`}
                src={image.src}
                alt={image.alt}
              />
            ))}
          </div>
        </Row>
      </section>
    </>
  );
};

export default Service;
