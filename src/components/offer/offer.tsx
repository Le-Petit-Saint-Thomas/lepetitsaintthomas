import { FC } from 'react';
import { LCSTPayPalForm } from '../paypalForm';
import { LCSTButton } from '../button';

export type LCSTOfferType = {
  alt: string;
  src: string;
  value?: string;
};

type LCSTOfferProps = {
  offers: LCSTOfferType[];
};

export const LCSTOffer: FC<LCSTOfferProps> = (props) => {
  const { offers } = props;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 pb-4 lg:pb-0">
      {offers.map((offers, index) => {
        const { src, alt, value } = offers;

        const isCoffret = value === 'coffret-sur-mesure';

        return (
          <div key={index} className="flex items-end justify-center relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={`w-full h-full object-cover px-4 pt-4 lg:p-4 ${
                index % 3 === 0 ? 'lg:pl-0' : 'lg:pl-4'
              } ${index % 3 === 2 ? 'lg:pr-0' : 'lg:pr-4'}`}
              src={src}
              alt={alt}
            />
            {value && !isCoffret ? (
              <div className="absolute mb-10 lg:mb-9">
                <LCSTPayPalForm value={value} />
              </div>
            ) : isCoffret ? (
              <div className="absolute mb-[50%]">
                <LCSTButton
                  type="primary"
                  href="mailto:reservationssaintthomas@gmail.com"
                >
                  Offrir ce coffret
                </LCSTButton>
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};
