import { FC, useRef } from 'react';
import type { LightGallery } from 'lightgallery/lightgallery';

import LightGalleryComponent from 'lightgallery/react';

import { Masonry } from 'react-plock';

import lgThumbnail from 'lightgallery/plugins/thumbnail';
import 'lightgallery/css/lg-thumbnail.css';

type LCSTMasonryProps = {
  images: string[];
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
        dynamicEl={images.map((image, idx) => ({
          src: image,
          thumb: image,
          alt: `image + ${idx}`,
        }))}
      />

      <Masonry
        items={images}
        config={{
          columns: [2, 3, 4],
          gap: [6, 6, 6],
          media: [640, 1024, 1280],
        }}
        render={(item, idx) => (
          <button
            onClick={() => lightbox.current?.openGallery(idx)}
            className="w-full h-auto border-none bg-transparent p-0 cursor-pointer hover:opacity-80"
          >
            <img
              src={item}
              alt="toto"
              style={{ width: '100%', height: 'auto' }}
            />
          </button>
        )}
      />
    </>
  );
};
