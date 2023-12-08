import { Col, Row } from 'antd';
import { FC } from 'react';
import { LPSTImage } from '../image';

export const LPSTReview: FC = () => {
  return (
    <Row
      className="text-white items-center justify-center bg-primary py-16 gap-4 !mx-0"
      gutter={128}
    >
      <Col span={24}>
        <div className="text-center">
          <h3 className="text-5xl ">Ils ont adoré...</h3>
        </div>
      </Col>
      <Col span={4}>
        <div className="text-center">
          <LPSTImage
            className="max-w-xs max-h-xs mb-4"
            src="/photos/restaurant/stars.png"
            alt="étoiles"
          />
          <p>
            Le chef de cuisine et son équipe font preuve d’une grande
            créativité. La cave est fort sympathique, le service très agréable
            et Magali guide parfaitement la clientèle dans le choix des vins
            <br />
            <br />
            <span className="font-medium">S. Guenot</span>
          </p>
        </div>
      </Col>
      <Col span={4}>
        <div className="text-center">
          <LPSTImage
            className="max-w-xs max-h-xs mb-4"
            src="/photos/restaurant/stars.png"
            alt="étoiles"
          />
          <p>
            L&apos;accueil est très agréable. Les saveurs étaient magnifiques à
            découvrir à chaque plat. Il faut, selon moi, voir ce lieu pas
            vraiment comme un restaurant mais comme un lieu d&apos;exposition
            d&apos;art &apos;art.
            <br />
            <br />
            <span className="font-medium">A. Hivert</span>
          </p>
        </div>
      </Col>
      <Col span={4}>
        <div className="text-center">
          <LPSTImage
            className="max-w-xs max-h-xs mb-4"
            src="/photos/restaurant/stars.png"
            alt="étoiles"
          />
          <p>
            Tout bonnement un régal pour les papilles. Les produits cuisinés
            sont de saison, le service irréprochable et le cadre magnifique.
            <br />
            <br />
            <span className="font-medium">C. Gibier</span>
          </p>
        </div>
      </Col>
    </Row>
  );
};
