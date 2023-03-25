/* eslint-disable @next/next/no-img-element */
import { FC } from 'react';

type LPSTImageTextProps = {
  src: string;
  alt: string;
  className?: string;
};

export const LPSTImageText: FC<LPSTImageTextProps> = (props) => {
  const { alt, src, className } = props;

  return (
    <>
      <img
        alt={alt}
        src={src}
        className={`!rounded-none ${className}`}
      />
      <span className="uppercase font-bold font-barlow text-lg text-white absolute top-2/4 left-2/4 translate-y-2/4 translate-x-2/4 z-10">
        {alt}
      </span>
    </>
  );
};
