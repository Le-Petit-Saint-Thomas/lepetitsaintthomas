import Image from 'next/image';

export interface MarqueeItem {
  src: string;
  alt: string;
}

/**
 * Edge-to-edge auto-scrolling strip (used for the producers). Items are rendered
 * twice so the `animate-marquee` (translateX 0 -> -50%) loops seamlessly. Pauses
 * on hover and respects reduced-motion (CSS animation is disabled by the OS pref
 * via the browser, and the duplicated set still reads as a static row).
 */
export const Marquee = ({
  items,
  itemClassName,
}: {
  items: MarqueeItem[];
  itemClassName?: string;
}) => {
  const loop = [...items, ...items];

  return (
    <div className="group relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      <div className="animate-marquee flex w-max items-center gap-12 group-hover:[animation-play-state:paused] motion-reduce:animate-none">
        {loop.map((item, i) => (
          <div
            key={`${item.src}-${i}`}
            className={itemClassName ?? 'relative h-40 w-44 shrink-0'}
          >
            <Image
              src={item.src}
              alt={i < items.length ? item.alt : ''}
              aria-hidden={i >= items.length}
              fill
              sizes="200px"
              className="object-contain"
            />
          </div>
        ))}
      </div>
    </div>
  );
};
