import { Row } from 'antd';
import { useRouter } from 'next/router';
import { FC } from 'react';

export const LCSTFooterCredentials: FC = () => {
  const router = useRouter();
  return (
    <section className="bg-[#D2C6BC] px-12 py-2 lg:px-0">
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
          href="https://greau-photographie.com/"
          target="_blank"
          rel="noreferrer"
        >
          © Photos: Estelle Greau
        </a>
        <a
          className="text-white hover:text-white font-barlow font-light"
          href="https://sarahmoinard.com/"
          target="_blank"
          rel="noreferrer"
        >
          Graphisme & Conception: Sarah Moinard
        </a>
        <span>
          © Réalisation:{' '}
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
