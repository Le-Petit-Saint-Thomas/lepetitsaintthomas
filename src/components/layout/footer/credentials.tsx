import { Row } from 'antd';
import { FC } from 'react';

export const LPSTFooterCredentials: FC = () => {
  return (
    <section className="bg-black px-12 py-2 lg:px-0">
      <Row className="gap-2 align-middle justify-evenly">
        <span>Mentions légales et CGV</span>
        <span>© Photos</span>
        <a
          className="text-white hover:text-white font-barlow font-light"
          href="https://www.pause-graphique.fr/"
          target="_blank"
          rel="noreferrer"
        >
          Graphisme
        </a>
        <span>
          © Création :{' '}
          <a
            className="text-white hover:text-white font-barlow font-light"
            href="https://sarahmoinard.com/"
            target="_blank"
            rel="noreferrer"
          >
            Sarah Moinard
          </a>
          ,{' '}
          <a
            className="text-white hover:text-white font-barlow font-light"
            href="https://github.com/maximebrmd/"
            target="_blank"
            rel="noreferrer"
          >
            Maxime Bourmaud
          </a>
        </span>
      </Row>
    </section>
  );
};
