import { FC } from 'react';
import { LPSTPayPalForm } from '../paypalForm';

export type LPSTOfferType = {
  alt: string;
  src: string;
  value?: string;
};

type LPSTOfferProps = {
  offers: LPSTOfferType[];
};

export const LPSTOffer: FC<LPSTOfferProps> = (props) => {
  const { offers } = props;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3">
      {offers.map((offers, index) => {
        const { src, alt, value } = offers;

        return (
          <div key={index} className="flex items-end justify-center relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={`w-full h-full object-cover p-4 ${
                index % 3 === 0 ? 'pl-0' : 'pl-4'
              } ${index % 3 === 2 ? 'pr-0' : 'pr-4'}`}
              src={src}
              alt={alt}
            />
            {value && (
              <div className="flex flex-row gap-2 absolute mb-16">
                <LPSTPayPalForm value={value} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
