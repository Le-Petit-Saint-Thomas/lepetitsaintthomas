'use client';

import { motion, useReducedMotion } from 'framer-motion';

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Inner-page hero whose background is a muted, looping video teaser instead of a
 * still image. Mirrors {@link InnerPageHero}'s layout (full-height band, dark
 * scrim so the fixed nav stays legible, eyebrow + Goudy title bottom-left) and
 * pins an optional "watch the full video" CTA to the bottom-right, over the clip.
 *
 * The video is plain HTML (`autoPlay loop muted playsInline`), so it costs no
 * client JS beyond the entrance animation. MP4 is a fallback for Safari/iOS,
 * which won't autoplay VP9 WebM; the browser downloads only one source.
 */
export const VideoHero = ({
  title,
  eyebrow,
  webmSrc,
  mp4Src,
  poster,
  href,
  linkLabel = 'Voir la vidéo',
}: {
  title: string;
  eyebrow?: string;
  webmSrc: string;
  mp4Src?: string;
  poster: string;
  href?: string;
  linkLabel?: string;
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
    <section className="relative flex min-h-dvh min-h-svh w-full items-end overflow-hidden bg-black">
      <video
        className="absolute inset-0 h-full w-full object-cover object-center"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        poster={poster}
        aria-hidden="true"
      >
        <source src={webmSrc} type="video/webm" />
        {mp4Src ? <source src={mp4Src} type="video/mp4" /> : null}
      </video>

      {/* Scrim: keeps the white nav + title legible over the footage. */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/30" />

      {/* Title, bottom-left */}
      <div className="relative z-10 mx-auto w-full max-w-screen-2xl px-5 pb-14 md:px-10 md:pb-20">
        {eyebrow && (
          <motion.p {...rise(0.1)} className="text-label text-white/85">
            {eyebrow}
          </motion.p>
        )}
        <motion.h1
          {...rise(0.2)}
          className="mt-3 font-serif text-[44px] leading-[1.02] text-white italic md:text-[72px]"
        >
          {title}
        </motion.h1>
      </div>

      {/* CTA, pinned bottom-right over the video */}
      {href && (
        <motion.a
          {...rise(0.35)}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-barlow hover:text-foreground absolute right-5 bottom-14 z-20 inline-flex items-center justify-center border border-white/80 bg-black/20 px-5 py-3 text-[11px] font-semibold tracking-[0.18em] text-white uppercase backdrop-blur-sm transition-colors duration-300 hover:bg-white md:right-10 md:bottom-20 md:px-6 md:text-xs"
        >
          {linkLabel}
        </motion.a>
      )}
    </section>
  );
};
