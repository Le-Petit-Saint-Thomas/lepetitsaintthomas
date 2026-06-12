import { FC } from 'react';
import Image from 'next/image';
import { LPSTPayPalForm } from '../paypalForm';

export type LPSTOfferType = {
  alt: string;
  src: string;
  value?: string;
  /** Intrinsic image dimensions (for next/image aspect ratio). */
  width?: number;
  height?: number;
};

type LPSTOfferProps = {
  offers: LPSTOfferType[];
};

export const LPSTOffer: FC<LPSTOfferProps> = (props) => {
  const { offers } = props;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 pb-4 lg:pb-0">
      {offers.map((offers, index) => {
        const { src, alt, value, width = 1161, height = 1509 } = offers;

        const isCoffret = value === 'Z2LFBGE6LR7XL';

        return (
          <div key={index} className="flex items-end justify-center relative">
            <Image
              className={`w-full h-auto object-cover px-4 pt-4 lg:p-4 ${
                index % 3 === 0 ? 'lg:pl-0' : 'lg:pl-4'
              } ${index % 3 === 2 ? 'lg:pr-0' : 'lg:pr-4'}`}
              src={src}
              alt={alt}
              width={width}
              height={height}
              sizes="(max-width: 768px) 100vw, 33vw"
            />
            {value && !isCoffret ? (
              <div className="absolute mb-10 lg:mb-9">
                <LPSTPayPalForm value={value} />
              </div>
            ) : isCoffret ? (
              <div className="absolute mb-[50%]">
                <LPSTPayPalForm value={value} />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
