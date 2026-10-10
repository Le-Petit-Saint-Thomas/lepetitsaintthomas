'use client';

import { useReducedMotion } from 'framer-motion';
import * as m from 'framer-motion/m';

import { KenBurnsImage } from '@/components/motion/ken-burns-image';

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Hero band for inner pages: a scrimmed, Ken-Burns background image with an
 * eyebrow + big Goudy title. The dark image is required so the fixed nav's
 * white text stays legible at the top of every page.
 */
export const InnerPageHero = ({
  title,
  eyebrow,
  image,
  alt,
}: {
  title: string;
  eyebrow?: string;
  image: string;
  alt: string;
}) => {
  const reduce = useReducedMotion();
  const rise = (delay: number) =>
    reduce
      ? {}
      : {
          animate: { opacity: 1, y: 0 },
          initial: { opacity: 0, y: 20 },
          transition: { delay, duration: 0.9, ease: EASE },
        };

  return (
    <section className="relative flex min-h-dvh min-h-svh w-full items-end overflow-hidden">
      <KenBurnsImage
        src={image}
        alt={alt}
        fill
        priority
        sizes="100vw"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/30" />
      {/* Slight brand-rust wash at the bottom, over the black scrim. */}
      <div className="absolute inset-0 bg-gradient-to-t from-[#c25e1c]/25 via-transparent to-transparent" />
      <div className="relative z-10 mx-auto w-full max-w-screen-2xl px-5 pb-14 md:px-10 md:pb-20">
        {eyebrow && (
          <m.p {...rise(0.1)} className="text-label text-white/85">
            {eyebrow}
          </m.p>
        )}
        <m.h1
          {...rise(0.2)}
          className="mt-3 font-serif text-[44px] leading-[1.02] text-white italic md:text-[72px]"
        >
          {title}
        </m.h1>
      </div>
    </section>
  );
};
