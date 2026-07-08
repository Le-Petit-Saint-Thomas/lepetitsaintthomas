import { cn } from "@lpst/shared-ui/utils";

type VideoTeaserProps = {
  /** WebM source (served to browsers that support VP9). */
  webmSrc: string;
  /** MP4 fallback (Safari/iOS, which won't autoplay VP9 WebM). Optional. */
  mp4Src?: string;
  /** Poster shown before the clip can play — prevents a blank box. */
  poster: string;
  /** Intrinsic dimensions, used to reserve the layout box and avoid CLS. */
  width: number;
  height: number;
  /** Accessible label for the (decorative) looping clip. */
  title?: string;
  /** Optional link to the full video (e.g. Vimeo). */
  href?: string;
  linkLabel?: string;
  className?: string;
};

/**
 * Lightweight, GIF-like looping video teaser. Autoplays muted with no controls
 * and no client JS (plain HTML `<video>`), so it stays cheap on the main thread.
 * Pair with a short, self-hosted clip and link out to the full video.
 */
export function VideoTeaser({
  webmSrc,
  mp4Src,
  poster,
  width,
  height,
  title,
  href,
  linkLabel = "Voir la vidéo complète",
  className,
}: VideoTeaserProps) {
  return (
    <figure className={cn("flex flex-col items-center gap-6", className)}>
      <video
        className="h-auto w-full"
        autoPlay
        loop
        muted
        playsInline
        preload="metadata"
        poster={poster}
        width={width}
        height={height}
        aria-label={title}
      >
        <source src={webmSrc} type="video/webm" />
        {mp4Src ? <source src={mp4Src} type="video/mp4" /> : null}
      </video>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center border border-primary bg-primary px-6 py-3 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
        >
          {linkLabel}
        </a>
      ) : null}
    </figure>
  );
}
