import { FC, useCallback, useRef } from 'react';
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

function toWebp(src: string, variant: 'optimized' | 'thumbs') {
  const name = src.replace(/^photos\/gallery\//, '').replace(/\.[^.]+$/, '');
  return `photos/gallery/${variant}/${name}.webp`;
}

const preloadedUrls = new Set<string>();

function preloadImage(src: string) {
  if (preloadedUrls.has(src)) return;
  preloadedUrls.add(src);
  const img = new Image();
  img.src = src;
}

export const LCSTMasonry: FC<LCSTMasonryProps> = ({ images }) => {
  const lightbox = useRef<LightGallery | null>(null);

  const handlePointerEnter = useCallback(
    (idx: number) => {
      preloadImage(toWebp(images[idx].src, 'optimized'));
      if (idx > 0) preloadImage(toWebp(images[idx - 1].src, 'optimized'));
      if (idx < images.length - 1)
        preloadImage(toWebp(images[idx + 1].src, 'optimized'));
    },
    [images],
  );

  return (
    <>
      <LightGalleryComponent
        onInit={(ref) => {
          if (ref) {
            lightbox.current = ref.instance;
          }
        }}
        licenseKey="GPL-3.0-or-later"
        plugins={[lgThumbnail]}
        preload={2}
        dynamic
        dynamicEl={images.map((image) => ({
          src: toWebp(image.src, 'optimized'),
          thumb: toWebp(image.src, 'thumbs'),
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
            onPointerEnter={() => handlePointerEnter(item.idx)}
            className="w-full h-auto border-none bg-transparent p-0 cursor-pointer hover:opacity-80"
          >
            <img
              src={toWebp(item.src, 'thumbs')}
              alt={`image + ${item.idx}`}
              loading={item.idx < 4 ? 'eager' : 'lazy'}
              decoding="async"
              style={{ width: '100%', height: 'auto' }}
            />
          </button>
        )}
      />
    </>
  );
};
