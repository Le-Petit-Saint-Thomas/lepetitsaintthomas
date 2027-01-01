import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { cn } from 'lpst-ui/lib/utils';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ResponsivePicture } from '@/components/responsive-picture';
import { getTranslations } from '@/i18n/catalog';
import type { Locale } from '@/i18n/routing';

export interface CarouselItem {
  readonly alt?: string;
  readonly src: string;
  readonly title?: string;
}

const EASE = [0.16, 1, 0.3, 1] as const;
const AUTOPLAY_MS = 5500;

export const Carousel = ({
  aspect = 'aspect-[4/5]',
  items,
  locale,
}: {
  readonly aspect?: string;
  readonly items: readonly CarouselItem[];
  readonly locale: Locale;
}) => {
  const t = getTranslations(locale, 'common');
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const startX = useRef<number | null>(null);

  const go = useCallback(
    (i: number) => setActive((i + items.length) % items.length),
    [items.length]
  );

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

  if (!item) {
    return null;
  }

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
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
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
          <ResponsivePicture
            src={item.src}
            alt={item.alt ?? item.title ?? ''}
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="h-full w-full object-cover"
            draggable={false}
          />
        </motion.div>
      </AnimatePresence>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/65 via-black/15 to-transparent" />

      {item.title ? (
        <span className="pointer-events-none absolute bottom-6 left-6 font-serif text-2xl text-white italic md:text-3xl">
          {item.title}
        </span>
      ) : null}

      <div className="absolute right-3 bottom-3 flex gap-1">
        <motion.button
          type="button"
          aria-label={t('previousImage')}
          onClick={() => go(active - 1)}
          className="flex size-11 appearance-none items-center justify-center border-0 bg-transparent text-white"
          whileHover={{ scale: 1.2 }}
          whileTap={{ scale: 0.9 }}
          transition={{ damping: 15, stiffness: 400, type: 'spring' }}
        >
          <ChevronLeft className="size-6" />
        </motion.button>
        <motion.button
          type="button"
          aria-label={t('nextImage')}
          onClick={() => go(active + 1)}
          className="flex size-11 appearance-none items-center justify-center border-0 bg-transparent text-white"
          whileHover={{ scale: 1.2 }}
          whileTap={{ scale: 0.9 }}
          transition={{ damping: 15, stiffness: 400, type: 'spring' }}
        >
          <ChevronRight className="size-6" />
        </motion.button>
      </div>
    </div>
  );
};
