import { Row } from 'antd';
import Link from 'next/link';
import { FC } from 'react';
import * as CookieConsent from 'vanilla-cookieconsent';

export const LPSTFooterCredentials: FC = () => {
  return (
    <section className="bg-black px-12 py-2 lg:px-0">
      <Row className="gap-2 align-middle justify-evenly">
        <Link
          className="text-white hover:text-white font-barlow font-light"
          href="/cgv"
        >
          Mentions légales et CGV
        </Link>
        {/* An action (opens the consent UI), not navigation — use a real
            keyboard-operable button styled as a link. */}
        <button
          type="button"
          className="text-white hover:text-white font-barlow font-light bg-transparent border-0 p-0 cursor-pointer"
          onClick={() => CookieConsent.showPreferences()}
        >
          Gérer les cookies
        </button>
        <Link
          className="text-white hover:text-white font-barlow font-light"
          href="/photos"
        >
          © Photos
        </Link>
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
