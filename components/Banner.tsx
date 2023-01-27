import React, { ReactElement } from 'react';
import Image from 'next/image';

type BannerProps = {
  children?: Array<ReactElement>;
  image: string;
};
export default function Banner(props: BannerProps): ReactElement {
  const { children = [], image } = props;

  return (
    <div className="container px-5 py-2 mx-auto lg:pt-12 lg:px-32">
      <Image
        src={image}
        alt="Photo de la premiere salle"
        layout="fill"
        objectFit="contain"
      ></Image>
      <div className="flex justify-center absolute -m-1 md:-m-2">
        <>
          {children.map((child: ReactElement, index: number) => {
            return <div key={index}>{child}</div>;
          })}
        </>
      </div>
    </div>
  );
}

export { Banner };
