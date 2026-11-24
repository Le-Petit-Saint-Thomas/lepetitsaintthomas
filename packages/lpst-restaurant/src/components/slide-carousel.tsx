'use client';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { cn } from 'lpst-ui/lib/utils';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface CarouselItem {
  src: string;
  title?: string;
  alt?: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;
const AUTOPLAY_MS = 5500;

/**
 * Editorial crossfade carousel. The image fills the frame; the only controls are
 * a Goudy caption and two minimal arrows, both *inside* the image, so it reads as
 * a magazine spread. Auto-advances (paused on hover / reduced-motion), with manual
 * arrows + swipe; any manual move resets the timer.
 */
export const Carousel = ({
  items,
  aspect = 'aspect-[4/5]',
}: {
  items: CarouselItem[];
  aspect?: string;
}) => {
  const t = useTranslations('common');
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const startX = useRef<number | null>(null);

  const go = useCallback(
    (i: number) => setActive((i + items.length) % items.length),
    [items.length]
  );

  // Auto-advance. Re-runs on every `active` change, so manual navigation resets
  // the countdown. Disabled while hovered or when reduced-motion is preferred.
  useEffect(() => {
    if (paused || reduce || items.length < 2) {
      return;
    }

    const id = setTimeout(
      () => setActive((active + 1) % items.length),
      AUTOPLAY_MS
    );

    return () => clearTimeout(id);
  }, [active, paused, reduce, items.length]);

  const item = items[active];

  const onPointerDown = (e: React.PointerEvent) => {
    startX.current = e.clientX;
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (startX.current === null) {
      return;
    }

    const dx = e.clientX - startX.current;
    startX.current = null;

    if (dx < -50) {
      go(active + 1);
    } else if (dx > 50) {
      go(active - 1);
    }
  };

  return (
    <div
      className={cn(
        'relative w-full touch-pan-y overflow-hidden select-none',
        aspect
      )}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <AnimatePresence initial={false}>
        <motion.div
          key={active}
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            opacity: { duration: 0.7, ease: EASE },
            scale: { duration: AUTOPLAY_MS / 1000, ease: 'linear' },
          }}
        >
          <Image
            src={item.src}
            alt={item.alt ?? item.title ?? ''}
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
            draggable={false}
          />
        </motion.div>
      </AnimatePresence>

      {/* Bottom scrim for control legibility */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />

      {/* Caption */}
      {item.title && (
        <span className="pointer-events-none absolute bottom-6 left-6 font-serif text-2xl text-white italic md:text-3xl">
          {item.title}
        </span>
      )}

      {/* Arrows — bare white chevrons; framer-motion spring nudge on hover */}
      <div className="absolute right-5 bottom-5 flex gap-1.5">
        <motion.button
          type="button"
          aria-label={t('previousImage')}
          onClick={() => go(active - 1)}
          className="appearance-none border-0 bg-transparent p-1.5 text-white"
          whileHover={{ scale: 1.3 }}
          whileTap={{ scale: 0.9 }}
          transition={{ damping: 15, stiffness: 400, type: 'spring' }}
        >
          <ChevronLeft className="size-6" />
        </motion.button>
        <motion.button
          type="button"
          aria-label={t('nextImage')}
          onClick={() => go(active + 1)}
          className="appearance-none border-0 bg-transparent p-1.5 text-white"
          whileHover={{ scale: 1.3 }}
          whileTap={{ scale: 0.9 }}
          transition={{ damping: 15, stiffness: 400, type: 'spring' }}
        >
          <ChevronRight className="size-6" />
        </motion.button>
      </div>
    </div>
  );
};
