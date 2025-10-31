import { FC, useRef } from 'react';
import type { LightGallery } from 'lightgallery/lightgallery';

import LightGalleryComponent from 'lightgallery/react';

import { Masonry } from 'react-plock';

import lgThumbnail from 'lightgallery/plugins/thumbnail';

type LCSTMansoryImagesProps = {
  src: string;
  idx: number;
};

type LCSTMasonryProps = {
  images: LCSTMansoryImagesProps[];
};

export const LCSTMasonry: FC<LCSTMasonryProps> = ({ images }) => {
  const lightbox = useRef<LightGallery | null>(null);

  return (
    <>
      <LightGalleryComponent
        onInit={(ref) => {
          if (ref) {
            lightbox.current = ref.instance;
          }
        }}
        plugins={[lgThumbnail]}
        dynamic
        dynamicEl={images.map((image) => ({
          src: image.src,
          thumb: image.src,
          alt: `image + ${image.idx}`,
        }))}
      />

      <Masonry
        items={images}
        config={{
          columns: [2, 3, 4],
          gap: [6, 6, 6],
          media: [640, 1024, 1280],
        }}
        render={(item) => (
          <button
            onClick={() => lightbox.current?.openGallery(item.idx)}
            className="w-full h-auto border-none bg-transparent p-0 cursor-pointer hover:opacity-80"
          >
            <img
              src={item.src}
              alt={`image + ${item.idx}`}
              style={{ width: '100%', height: 'auto' }}
            />
          </button>
        )}
      />
    </>
  );
};
