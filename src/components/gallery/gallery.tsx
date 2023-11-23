import { FC } from 'react';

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
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={index}
          className="w-full h-full object-cover"
          src={image.src}
          alt={image.alt}
        />
      ))}
    </div>
  );
};
