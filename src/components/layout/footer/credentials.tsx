import { Flex, Row } from 'antd';
import { FC } from 'react';

export const LPSTFooterCredentials: FC = () => {
  return (
    <section className="bg-black px-12 py-2 lg:px-0">
      <Row className="gap-2 align-middle justify-evenly">
        <span>Mentions légales et CGV</span>
        <span>© Photos</span>
        <a
          className="text-white hover:text-white font-barlow font-light"
          href="http://www.pause-graphique.fr/"
          target="_blank"
          rel="noreferrer"
        >
          Graphisme
        </a>
        <span>© Création : Sarah Moinard, Maxime Bourmaud</span>
      </Row>
    </section>
  );
};
