import { useAnimationFrame, useReducedMotion } from 'framer-motion';
import { useEffect, useRef } from 'react';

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
  const baseCount = images.length;
  const looped = [...images, ...images, ...images, ...images];
  const reduce = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const visibleRef = useRef(false);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const el = containerRef.current;

    if (!el || typeof IntersectionObserver === 'undefined') {
      visibleRef.current = true;

      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        visibleRef.current = entries.some((entry) => entry.isIntersecting);
      },
      { rootMargin: '200px 0px' }
    );

    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  useAnimationFrame(() => {
    if (reduce || !visibleRef.current) {
      return;
    }

    const center = window.innerWidth / 2;
    const updates: { el: HTMLDivElement; scale: string }[] = [];

    for (const el of itemRefs.current) {
      if (!el) {
        continue;
      }

      const r = el.getBoundingClientRect();
      const dist = Math.abs(r.left + r.width / 2 - center);
      const pitch = r.width + 10;
      const s = 0.9 + 0.1 * Math.max(0, 1 - dist / pitch);
      updates.push({ el, scale: `scale(${s.toFixed(4)})` });
    }

    for (const { el, scale } of updates) {
      el.style.transform = scale;
    }
  });

  return (
    <div ref={containerRef} className="w-full overflow-hidden">
      <div className="animate-marquee flex w-max gap-[10px]">
        {looped.map((img, i) => {
          const isClone = i >= baseCount;

          return (
            <div
              key={`${img.src}-${i}`}
              aria-hidden={isClone || undefined}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              className="relative h-[290px] w-[351px] shrink-0 overflow-hidden md:h-[33vw] md:w-[40vw] lg:h-[476px] lg:w-[576px]"
            >
              <ResponsivePicture
                src={img.src}
                alt={isClone ? '' : img.alt}
                ariaHidden={isClone}
                sizes="(min-width: 1024px) 576px, (min-width: 768px) 40vw, 351px"
                className="absolute inset-0 h-full w-full object-cover"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
