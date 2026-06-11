import { Row } from 'antd';
import router from 'next/router';
import { FC } from 'react';
import * as CookieConsent from 'vanilla-cookieconsent';

export const LPSTFooterCredentials: FC = () => {
  return (
    <section className="bg-black px-12 py-2 lg:px-0">
      <Row className="gap-2 align-middle justify-evenly">
        <a
          className="text-white hover:text-white font-barlow font-light"
          rel="noreferrer"
          onClick={() => router.push('/cgv')}
        >
          Mentions légales et CGV
        </a>
        <a
          className="text-white hover:text-white font-barlow font-light"
          rel="noreferrer"
          onClick={() => CookieConsent.showPreferences()}
        >
          Gérer les cookies
        </a>
        <a
          className="text-white hover:text-white font-barlow font-light"
          rel="noreferrer"
          onClick={() => router.push('/photos')}
        >
          © Photos
        </a>
        <a
          className="text-white hover:text-white font-barlow font-light"
          href="https://pause-graphique.fr/"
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
