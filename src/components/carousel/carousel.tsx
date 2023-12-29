import { FC, useEffect, useRef, useState } from 'react';
import { Carousel, CarouselProps } from 'antd';
import { LPSTImage } from '../image';
import { CarouselRef } from 'antd/es/carousel';
import { LPSTButton } from '../button';

type LPSTCarouselItem = {
  src: string;
  title: string;
};

type LPSTCarouselProps = CarouselProps & {
  items: LPSTCarouselItem[];
};

export const LPSTCarousel: FC<LPSTCarouselProps> = (props) => {
  const [height, setHeight] = useState(384);
  const carouselRef = useRef<CarouselRef>(null);

  const { items } = props;

  useEffect(() => {
    if (carouselRef.current) {
      setHeight(
        carouselRef.current.innerSlider.list.querySelector('img')
          ?.clientHeight || 384
      );
    }
  }, [height]);

  const carouselItems = items.map((item, index) => (
    <div className="max-h-72" key={index}>
      <LPSTImage src={item.src} alt={item.title} />
    </div>
  ));

  const carouselButton = items.map((item, index) => (
    <LPSTButton
      key={index}
      className="text-white"
      type="text"
      onClick={() => goTo(index)}
    >
      {item.title}
    </LPSTButton>
  ));

  const goTo = (slide: number) => {
    if (carouselRef.current) {
      carouselRef.current.goTo(slide, false);
    }
  };

  return (
    <div className="max-w-lg m-auto">
      <Carousel ref={carouselRef} dots={false} {...props}>
        {carouselItems}
      </Carousel>
      <div className="flex justify-center items-center gap-2 py-3 bg-primary -mx-[20px] -mt-[11.5rem] pt-48">
        {carouselButton}
      </div>
    </div>
  );
};
