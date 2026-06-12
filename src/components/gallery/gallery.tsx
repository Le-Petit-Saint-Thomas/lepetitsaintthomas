import { FC } from 'react';
import Image from 'next/image';

type LPSTGalleryProps = {
  images: LPSTGalleryImage[];
};

export type LPSTGalleryImage = {
  alt: string;
  src: string;
};

export const LPSTGallery: FC<LPSTGalleryProps> = (props) => {
  const { images } = props;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3">
      {images.map((image, index) => (
        <Image
          key={index}
          className="w-full h-full object-cover"
          src={image.src}
          alt={image.alt}
          width={425}
          height={300}
          sizes="(max-width: 640px) 50vw, 33vw"
        />
      ))}
    </div>
  );
};
