import { FC } from 'react';
import { Masonry } from 'react-plock';

type LCSTMasonryProps = {
  images: string[];
};

export const LCSTMasonry: FC<LCSTMasonryProps> = ({ images }) => {
  return (
    <Masonry
      items={images}
      config={{
        columns: [1, 2, 3],
        gap: [24, 12, 6],
        media: [640, 1024, 1280],
      }}
      render={(item, idx) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={idx}
          src={item}
          loading="lazy"
          alt="Villa"
          style={{ width: '100%', height: 'auto' }}
        />
      )}
    />
  );
};
