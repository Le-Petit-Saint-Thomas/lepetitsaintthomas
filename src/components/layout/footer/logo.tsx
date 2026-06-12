import { FC } from 'react';
import { LPSTImage } from '../../image';

export const LPSTFooterLogo: FC = () => {
  return (
    <section className="flex items-center justify-center bg-[#404040] py-8">
      <LPSTImage
        className="max-w-xs"
        src="/logos/logo-large-white.svg"
        alt="Le Petit Saint Thomas"
      ></LPSTImage>
    </section>
  );
};
