import { Button, Flex, Segmented } from 'antd';
import { FC } from 'react';
import { LPSTButton } from '../../button';

export const LPSTFooterCredentials: FC = () => {
  return (
    <section className="bg-black py-2">
      <Flex gap="small" align='center' justify='space-evenly'>
        <span>
          {/* TODO: Add PDF link or page URL */}
          Mentions légales et CGV
        </span>
        <span>© Photos</span>
        <a
        className='text-white hover:text-white font-barlow'
          href="http://www.pause-graphique.fr/"
          target="_blank" rel="noreferrer"> Graphisme</a>
        <span>© Création : Sarah Moinard, Maxime Bourmaud</span>
      </Flex>
    </section>
  );
};
