import { FC } from 'react';
import { LCSTGalleryImage } from '../gallery';

type LCSTHousingGalleryProps = {
  images: LCSTGalleryImage[];
};

export const LCSTHousingGallery: FC<LCSTHousingGalleryProps> = (props) => {
  const { images } = props;

  return (
    <>
      <div className="grid grid-cols-4 gap-4">
        {images.slice(0, 2).map((image, index) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`image-${image.src}-${index}`}
            className={`w-full h-full object-cover ${index === 0 ? 'col-span-3' : 'col-span-1'}`}
            src={image.src}
            alt={image.alt}
          />
        ))}
      </div>
      <div className="grid grid-cols-4 gap-4 mt-4">
        {images.slice(2).map((image, index) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={`image-${image.src}-${index + 2}`}
            className="w-full h-full object-cover col-span-1"
            src={image.src}
            alt={image.alt}
          />
        ))}
      </div>
    </>
  );
};
