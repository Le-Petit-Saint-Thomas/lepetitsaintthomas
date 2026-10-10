'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';

import poster from '../../../public/videos/pst-home-poster.jpg';

/** The poster paints first; video never competes with fonts or the first paint. */
export const HeroVideo = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    // SAFETY: Network Information is optional and only exposes the save-data hint.
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    if (
      !video ||
      connection?.saveData ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let idleId: number | undefined;
    let frameId: number | undefined;
    const start = async () => {
      video.src = video.canPlayType('video/webm')
        ? '/videos/pst-home.webm'
        : '/videos/pst-home.mp4';
      try {
        await video.play();
      } catch {
        // Autoplay can be disabled by browser preferences; retain the poster.
      }
    };
    const schedule = () => {
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(start);
      } else {
        frameId = requestAnimationFrame(start);
      }
    };
    if (document.readyState === 'complete') {
      schedule();
    } else {
      window.addEventListener('load', schedule, { once: true });
    }
    return () => {
      window.removeEventListener('load', schedule);
      if (idleId !== undefined) {
        window.cancelIdleCallback(idleId);
      }
      if (frameId !== undefined) {
        cancelAnimationFrame(frameId);
      }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, []);

  return (
    <>
      <Image
        src={poster}
        alt=""
        fill
        preload
        sizes="100vw"
        className="object-cover object-center"
      />
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover object-center"
        style={{ opacity: playing ? 1 : 0 }}
        onPlaying={() => setPlaying(true)}
        loop
        muted
        playsInline
        preload="none"
        aria-hidden="true"
      />
    </>
  );
};
