import { Col, Row } from 'antd';
import { NextPage } from 'next';
import { LCSTButton, LCSTGalleryImage } from '../../components';

export const Privatisation: NextPage = () => {
  const serviceIncludedImages: LCSTGalleryImage[] = [
    {
      src: '/photos/privatisation/meeting.jpg',
      alt: 'Réunion',
    },
    {
      src: '/photos/privatisation/table.jpg',
      alt: 'Table à mangé',
    },
    {
      src: '/photos/privatisation/appetizer.jpg',
      alt: 'Amuse-bouche',
    },
    {
      src: '/photos/privatisation/working.jpg',
      alt: 'Travail',
    },
  ];

  return (
    <section className="px-12 py-12 md:py-24">
      <Row gutter={[0, 48]}>
        <Col xs={{ span: 24 }} md={{ span: 12 }}>
          <h3 className="text-2xl uppercase pb-4">Privatisation</h3>
          <div className="text-justify">
            <p>
              <span className="text-base">
                Besoin d’un lieu chaleureux et atypique pour vous réunir ?
              </span>
            </p>
            <br />
            <p>
              Shooting photo, tournage, séminaire d’entreprise, enterrement de vie
              de jeune fille ou de garçon, week-end en famille ou entre amis,
              mariage en petit comité, anniversaire... nous vous accueillons avec
              plaisir pour vos célébrations privées et professionnelles.
            </p>
            <br />
            <p>
              Les espaces se louent à la demi-journée, à la journée ou pour une ou
              plusieurs nuitées.
            </p>
            <br />
            <p>
              N&apos;hésitez pas à faire appel à nos prestations de service en
              supplément pour compléter votre expérience :
            </p>
            <br />
            <ul>
              <li>service traiteur</li>
              <li>location de vaisselle et de mobilier</li>
              <li>repas à emporter</li>
              <li>petits-déjeuners faits maison</li>
              <li>dégustation de vins</li>
              <li>cours de sport</li>
              <li>massage... </li>
            </ul>
          </div>
        </Col>
        <Col span={12} className="hidden md:block">
          <div className="pl-12">
            <img
              className="w-full h-full object-cover"
              src={'/photos/privatisation/sauna.jpg'}
              alt={'Sauna'}
            ></img>
          </div>
        </Col>
        <Col span={24}>
          <Row className="items-center justify-center text-center gap-6">
            <LCSTButton className="text-white bg-[#42462F]" href="/service">
              Découvrez nos services en plus
            </LCSTButton>
            <LCSTButton
              className="text-white bg-[#42462F]"
              href="mailto:contact@leclosdupetitsaintthomas.com"
            >
              Vous souhaitez privatiser ? Contactez-nous !
            </LCSTButton>
          </Row>
        </Col>
        <Col span={24}>
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-4 gap-6">
            {serviceIncludedImages.map((image, index) => (
               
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
  );
};

export default Privatisation;
