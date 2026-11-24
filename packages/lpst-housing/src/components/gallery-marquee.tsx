'use client';

import { useAnimationFrame, useReducedMotion } from 'framer-motion';
import Image from 'next/image';
import { useRef } from 'react';

interface Item {
  src: string;
  alt: string;
}

/**
 * Bundle gallery marquee: a CSS-translated row of 576×476 slides; each slide
 * scales from 0.9 (off-centre, → 518×429) up to 1.0 as its centre passes the
 * viewport centre, so the focused image grows out of the row. The scale is
 * transform-only (visual), so the layout pitch never reflows. Driven per-frame.
 */
export const GalleryMarquee = ({
  images,
  sizes,
}: {
  images: Item[];
  sizes?: string;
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
            <Image
              src={img.src}
              alt={img.alt}
              fill
              sizes={sizes ?? '(min-width: 810px) 576px, 290px'}
              className="object-cover"
            />
          </div>
        ))}
      </div>
    </div>
  );
};
