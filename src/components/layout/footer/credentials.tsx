import { Button, Flex, Segmented } from 'antd';
import { FC } from 'react';
import { LPSTButton } from '../../button';

export const LPSTFooterCredentials: FC = () => {
  return (
    <section className="bg-black">
      <Flex gap="small" align='center' justify='space-evenly'>
        <span>
          {/* TODO: Add PDF link or page URL */}
          Mentions légales et CGV
        </span>
        <span>© Photos : Estelle Gréau / Dorothée Buteau / InBloom Studio / Sophie Masiewicz / Patrick Barbereau & Sarah Moinard</span>
        <LPSTButton
          className="p-0 !text-white"
          type="link"
          href="http://www.pause-graphique.fr/"
          target="_blank"
        >
          Graphisme
        </LPSTButton>
        <span>Réalisation : Sarah Moinard, Maxime Bourmaud</span>
      </Flex>
    </section>
  );
};
