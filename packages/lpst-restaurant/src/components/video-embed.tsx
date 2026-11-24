'use client';

import dynamic from 'next/dynamic';

// react-player touches `window`, so load it client-only.
const ReactPlayer = dynamic(() => import('react-player'), { ssr: false });

/** 16:9 responsive video player (Vimeo/YouTube/file URLs via react-player). */
export const VideoEmbed = ({ url, title }: { url: string; title?: string }) => (
  <div
    className="relative w-full overflow-hidden pt-[56.25%]"
    aria-label={title}
  >
    <ReactPlayer
      className="absolute top-0 left-0"
      url={url}
      width="100%"
      height="100%"
      controls
      muted
    />
  </div>
);
