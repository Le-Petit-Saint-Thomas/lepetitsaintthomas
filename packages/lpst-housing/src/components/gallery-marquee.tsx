import { useAnimationFrame, useReducedMotion } from 'framer-motion';
import { useRef } from 'react';

import { ResponsivePicture } from '@/components/responsive-picture';

interface Item {
  readonly src: string;
  readonly alt: string;
}

export const GalleryMarquee = ({
  images,
}: {
  readonly images: readonly Item[];
}) => {
  const looped = [...images, ...images, ...images, ...images];
  const reduce = useReducedMotion();
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useAnimationFrame(() => {
    if (reduce) {
      return;
    }

    const center = window.innerWidth / 2;

    for (const el of itemRefs.current) {
      if (!el) {
        continue;
      }

      const r = el.getBoundingClientRect();
      const dist = Math.abs(r.left + r.width / 2 - center);
      const pitch = el.offsetWidth + 10;
      const s = 0.9 + 0.1 * Math.max(0, 1 - dist / pitch);
      el.style.transform = `scale(${s.toFixed(4)})`;
    }
  });

  return (
    <div className="w-full overflow-hidden">
      <div className="animate-marquee flex w-max gap-[10px]">
        {looped.map((img, i) => (
          <div
            key={`${img.src}-${i}`}
            ref={(el) => {
              itemRefs.current[i] = el;
            }}
            className="relative h-[290px] w-[351px] shrink-0 overflow-hidden md:h-[33vw] md:w-[40vw] lg:h-[476px] lg:w-[576px]"
          >
            <ResponsivePicture
              src={img.src}
              alt={img.alt}
              sizes="(min-width: 1024px) 576px, (min-width: 768px) 40vw, 351px"
              className="absolute inset-0 h-full w-full object-cover"
            />
          </div>
        ))}
      </div>
    </div>
  );
};
