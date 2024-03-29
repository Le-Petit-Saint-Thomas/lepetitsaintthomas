import { FC } from 'react';
import { Carousel, CarouselProps } from 'antd';
import { LPSTImage } from '../image';

type LPSTCarouselProducerItem = {
  src: string;
  alt: string;
};

type LPSTCarouselProducerProps = CarouselProps & {
  items: LPSTCarouselProducerItem[];
};

export const LPSTCarouselProducer: FC<LPSTCarouselProducerProps> = (props) => {
  const { items } = props;

  const carouselItems = items.map((item, index) => (
    <div key={index} className="!flex items-center justify-center">
      <LPSTImage
        height={300}
        className="max-w-xs h-auto"
        src={item.src}
        alt={item.alt}
      />
    </div>
  ));

  return (
    <Carousel autoplay dots={false} {...props}>
      {carouselItems}
    </Carousel>
  );
};
