import { FC } from 'react';
import { LPSTImage } from '../../image';

export const LPSTFooterLogo: FC = () => {
  return (
    <section className="flex items-center justify-center bg-[#404040] py-4">
      <LPSTImage
        className="max-h-xs max-w-xs"
        src="/logos/footer.png"
        alt="logo"
      ></LPSTImage>
    </section>
  );
};
