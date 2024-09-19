import { NextPage } from 'next';
import {
  LCSTOpenProArty,
  LCSTOpenProAtelier,
  LCSTOpenProClos,
} from '../../components/openPro';
import { Col, Row } from 'antd';
import Script from 'next/script';

export const Contact: NextPage = () => {
  const onScriptLoad = () => {
    if (typeof window !== 'undefined' && window.AllianceReseaux) {
      // Initialize Clos widget
      const widgetProduitClos = window.AllianceReseaux.Widget.Instance('Produit', {
        idPanier: 'MQUxMTE',
        idIntegration: 316,
        langue: 'fr',
        ui: 'OSMB-131925-1',
      });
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

      <Row>
        <Col className="items-center justify-center" span={8}>
          <h3>Clos</h3>
          <p></p>
        </Col>
        <Col span={16}>
          <LCSTOpenProClos />
        </Col>
      </Row>
      <Row>
        <Col className="items-center justify-center" span={8}>
          <h3>Arty</h3>
          <p></p>
        </Col>
        <Col span={16}>
          <LCSTOpenProArty />
        </Col>
      </Row>
      <Row>
        <Col className="items-center justify-center" span={8}>
          <h3>Atelier</h3>
          <p></p>
        </Col>
        <Col span={16}>
          <LCSTOpenProAtelier />
        </Col>
      </Row>
    </>
  );
};

export default Contact;
