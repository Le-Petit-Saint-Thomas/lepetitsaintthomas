/* eslint-disable jsx-a11y/alt-text */
import { NextPage } from 'next';
import {
  LCSTOpenProArty,
  LCSTOpenProAtelier,
  LCSTOpenProClos,
} from '../../components/openPro';
import { Col, Row } from 'antd';
import Script from 'next/script';
import { LCSTButton, LCSTGallery, LCSTGalleryImage } from '../../components';
import Link from 'next/link';

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    AllianceReseaux: any;
  }
}

export const Contact: NextPage = () => {
  const onScriptLoad = () => {
    if (typeof window !== 'undefined' && window.AllianceReseaux) {
      // Initialize Clos widget
      const widgetProduitClos = window.AllianceReseaux.Widget.Instance(
        'Produit',
        {
          idPanier: 'MQUxMTE',
          idIntegration: 316,
          langue: 'fr',
          ui: 'OSMB-131925-1',
        },
      );
      widgetProduitClos.PreApp('panier.target', '_blank');
      widgetProduitClos.Initialise();

      // Initialize Arty widget
      const widgetProduit2 = window.AllianceReseaux.Widget.Instance('Produit', {
        idPanier: 'MQUxMTE',
        idIntegration: 316,
        langue: 'fr',
        ui: 'OSMB-131925-2',
      });
      widgetProduit2.PreApp('panier.target', '_blank');
      widgetProduit2.Initialise();

      // Initialize Atelier widget
      const widgetProduit3 = window.AllianceReseaux.Widget.Instance('Produit', {
        idPanier: 'MQUxMTE',
        idIntegration: 316,
        langue: 'fr',
        ui: 'OSMB-131925-3',
      });
      widgetProduit3.PreApp('panier.target', '_blank');
      widgetProduit3.Initialise();
    }
  };

  const images: LCSTGalleryImage[] = [
    {
      src: '/photos/contact/gallery-1.jpg',
      alt: 'Extérieur de la villa',
    },
    {
      src: '/photos/contact/gallery-2.jpg',
      alt: "Table à manger à l'intérieur",
    },
    {
      src: '/photos/contact/gallery-3.jpg',
      alt: "L'escalier",
    },
  ];

  return (
    <>
      <link
        href="https://gadget.open-system.fr/widgets/themes/api15/rel/themes/mbp-v2/api.min.css"
        rel="stylesheet"
        type="text/css"
      />

      <link
        href="https://gadget.open-system.fr/widgets/themes/api15/rel/themes/mbp-v2/api-panier.min.css"
        rel="stylesheet"
        type="text/css"
      />

      <Script
        src="https://gadget.open-system.fr/widgets-libs/rel/noyau-1.0.min.js"
        strategy="lazyOnload"
        onLoad={onScriptLoad}
      />

      {/* #region */}
      <section>
        <Row className="bg-primary items-center justify-center">
          <Col
            className="text-white text-center uppercase pt-12 lg:pt-0 lg:pl-12"
            xs={{ span: 24, order: 1 }}
            lg={{ span: 6, order: 1 }}
          >
            <h3 className="text-2xl">Le clos</h3>
            <p>
              = la villa arty + l&apos;atelier d’artistes jusqu&apos;à 18
              couchages
              <br />
              exterieur privatisé
            </p>
          </Col>
          <Col
            className="pt-4 pb-12 md:py-12 md:px-48 lg:px-24"
            xs={{ span: 24, order: 2 }}
            lg={{ span: 18, order: 2 }}
          >
            <LCSTOpenProClos />
          </Col>
        </Row>
        <Row className="bg-[#A8C5D6] items-center justify-center">
          <Col
            className="text-white text-center uppercase pt-12 lg:pt-0 lg:pl-12"
            xs={{ span: 24, order: 1 }}
            lg={{ span: 6, order: 1 }}
          >
            <h3 className="text-2xl">
              La villa
              <br />
              Arty
            </h3>
            <p>
              Jusqu&apos;à 12 couchages
              <br />
              exterieur partagé
            </p>
          </Col>
          <Col
            className="pt-4 pb-12 md:py-12 md:px-48 lg:px-24"
            xs={{ span: 24, order: 1 }}
            lg={{ span: 18, order: 2 }}
          >
            <LCSTOpenProArty />
          </Col>
        </Row>
        <Row className="bg-[#397207] items-center justify-center">
          <Col
            className="text-white text-center uppercase pt-12 lg:pt-0 lg:pl-12"
            xs={{ span: 24, order: 1 }}
            lg={{ span: 6, order: 1 }}
          >
            <h3 className="text-2xl">
              l&apos;atelier
              <br />
              d&apos;artistes
            </h3>
            <p>
              Jusqu&apos;à 6 couchages
              <br />
              exterieur partagé
            </p>
          </Col>
          <Col
            className="pt-4 pb-12 md:py-12 md:px-48 lg:px-24"
            xs={{ span: 24, order: 1 }}
            lg={{ span: 18, order: 2 }}
          >
            <LCSTOpenProAtelier />
          </Col>
        </Row>
        {/* #endregion */}
      </section>

      <section className="[&_*]:justify-center [&_*]:items-center [&_*]:text-center py-12">
        <Row className="px-12 pb-6">
          <p className="text-xl not-italic">
            Le Clos du Petit Saint Thomas est composé de deux bâtiments : <br />
            La Villa Arty et l’Atelier d’Artistes, reliés par le patio
            extérieur.
            <br />
            <br />
            <span className="font-bold">
              Vous pouvez privatiser l’un, l’autre, ou le tout !
            </span>
          </p>
        </Row>
        <Row className="px-12 pb-6">
          <LCSTGallery images={images} />
        </Row>
        <Row className="[&_h5]:uppercase px-12" gutter={[0, 16]}>
          <Col span={24}>
            <h5 className="text-sm font-goudy">services inclus</h5>
            <p className="not-italic">
              Les prix indiqués ci-dessus comprennent le linge de maison (draps,
              serviettes, torchons) ainsi que les produits de bain (gel douche,
              savon mains, shampooing).
              <br />
              Pour débuter votre séjour, nous mettons à disposition quelques
              rouleaux de papier wc, pastilles lave-vaisselle, café... Le
              réassort de ces produits est à la charge du client.
            </p>
          </Col>
          <Col span={24}>
            <h5 className="text-sm font-goudy">menage</h5>
            <p className="not-italic">
              Les frais de ménage sont à régler en supplément lors de votre
              réservation. Pour les séjours de plus de 10 jours, un ménage
              supplémentaire est compris. Si vous souhaitez qu’un ménage
              supplémentaire (en plus de celui de fin de séjour) soit fait sur
              les séjours de moins de 10 jours, cela est possible, à votre
              charge.
            </p>
          </Col>
          <Col span={24}>
            <h5 className="text-sm font-goudy">caution</h5>
            <p className="not-italic">
              Un chèque de caution vous sera demandé lors de votre réservation :
              2000€ pour la Villa Arty, 2000€ pour l’Atelier d’Artistes, 4000€
              pour les deux.
            </p>
          </Col>
          <Col span={24}>
            <h5 className="text-sm font-goudy">exterieur</h5>
            <p className="not-italic">
              La Villa Arty et l’Atelier d’Artistes sont reliés par un patio
              central commun aux deux hébergements. Si vous ne louez que la
              Villa Arty ou que l’Atelier d’Artistes, il est possible que
              d’autres clients aient loué l’autre partie de la maison et que de
              ce fait, vous partagiez le patio central.
            </p>
          </Col>
          <Col span={24}>
            <p className="not-italic">
              <Link className="text-sm" href="/contrat">
                Consultez nos conditions générales de vente ici
              </Link>
            </p>
          </Col>
          <Col span={24}>
            <p className="font-bold">
              Pour toute question ou autre demande
              <br />
              (location à la demi-journée, à la journée, demande
              d’informations...)
            </p>
          </Col>
          <Col span={24}>
            <LCSTButton
              className="text-white bg-[#42462F]"
              href="mailto:contact@leclosdupetitsaintthomas.com"
            >
              Nous contacter
            </LCSTButton>
          </Col>
        </Row>
      </section>
    </>
  );
};

export default Contact;
