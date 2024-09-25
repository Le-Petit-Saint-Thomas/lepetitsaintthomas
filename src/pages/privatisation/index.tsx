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
    <>
      <section className="p-12">
        <Row gutter={[0, 16]}>
          <Col span={12}>
            <h3 className="uppercase pb-4">Privatisation</h3>
            <p>
              Besoin d’un lieu chaleureux et atypique pour vous réunir ?<br />
              <br />
              Shooting photo, tournage, séminaire d’entreprise, enterrement de
              vie de jeune fille ou de garçon, week-end en famille ou entre
              amis, mariage en petit comité, anniversaire... nous vous
              accueillons avec plaisir pour vos célébrations privées et
              professionnelles.
              <br />
              <br />
              Les espaces se louent à la demi-journée, à la journée ou pour une
              ou plusieurs nuitées. <br />
              <br />
              N’hésitez pas à faire appel à nos prestations de service en
              supplément pour compléter votre expérience :<br />
              <br />
              <ul>
                <li>service traiteur</li>
                <li>location de vaisselle et de mobilier</li>
                <li>repas à emporter</li>
                <li>petits-déjeuners faits maison</li>
                <li>dégustation de vins</li>
                <li>cours de sport</li>
                <li>massage...</li>
              </ul>
            </p>
          </Col>
          <Col span={12}>
            <div className="p-12">
              <img
                className="w-full h-full object-cover"
                src={serviceIncludedImages[0].src}
                alt={serviceIncludedImages[0].alt}
              ></img>
            </div>
          </Col>
          <Col span={24}>
            <Row className="items-center justify-center text-center">
              <LCSTButton className="text-white bg-[#42462F]">
                Découvrez nos services en plus
              </LCSTButton>
              <LCSTButton className="text-white bg-[#42462F]">
                Vous souhaitez privatiser ? Contactez-nous !
              </LCSTButton>
            </Row>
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
      </section>
    </>
  );
};

export default Privatisation;
