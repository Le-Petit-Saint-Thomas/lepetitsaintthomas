import { FC } from 'react';

type LCSTGalleryProps = {
  images: LCSTGalleryImage[];
};

export type LCSTGalleryImage = {
  alt: string;
  src: string;
};

export const LCSTGallery: FC<LCSTGalleryProps> = (props) => {
  const { images } = props;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-1 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-3 gap-12">
      {images.map((image, index) => (
        <img
          key={index}
          className="w-full h-full object-cover"
          src={image.src}
          alt={image.alt}
          loading={index < 3 ? 'eager' : 'lazy'}
          decoding="async"
        />
      ))}
    </div>
  );
};
