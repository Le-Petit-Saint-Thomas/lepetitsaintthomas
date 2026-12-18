import type { CSSProperties } from 'react';

import { formatSrcSet, getImageMeta } from '@/lib/image-manifest';

export interface ResponsivePictureProps {
  readonly alt: string;
  readonly ariaHidden?: boolean;
  readonly className?: string;
  readonly decoding?: 'async' | 'auto' | 'sync';
  readonly draggable?: boolean;
  readonly height?: number;
  readonly loading?: 'eager' | 'lazy';
  readonly priority?: boolean;
  readonly sizes?: string;
  readonly src: string;
  readonly style?: CSSProperties;
  readonly width?: number;
}

const resolveSources = (src: string) => {
  const meta = getImageMeta(src);

  return {
    avifSrcSet:
      meta?.avif && meta.avif.length > 0 ? formatSrcSet(meta.avif) : undefined,
    height: meta?.height,
    webpSrcSet:
      meta?.webp && meta.webp.length > 0 ? formatSrcSet(meta.webp) : undefined,
    width: meta?.width,
  };
};

export const ResponsivePicture = ({
  alt,
  ariaHidden,
  className,
  decoding = 'async',
  draggable,
  height,
  loading,
  priority = false,
  sizes = '100vw',
  src,
  style,
  width,
}: ResponsivePictureProps) => {
  const resolved = resolveSources(src);
  const img = (
    <img
      src={src}
      alt={alt}
      aria-hidden={ariaHidden ? 'true' : undefined}
      width={width ?? resolved.width}
      height={height ?? resolved.height}
      loading={loading ?? (priority ? 'eager' : 'lazy')}
      decoding={decoding}
      fetchPriority={priority ? 'high' : undefined}
      draggable={draggable}
      className={className}
      style={style}
    />
  );

  if (resolved.avifSrcSet === undefined && resolved.webpSrcSet === undefined) {
    return img;
  }

  return (
    <picture className="contents">
      {resolved.avifSrcSet ? (
        <source type="image/avif" srcSet={resolved.avifSrcSet} sizes={sizes} />
      ) : null}
      {resolved.webpSrcSet ? (
        <source type="image/webp" srcSet={resolved.webpSrcSet} sizes={sizes} />
      ) : null}
      {img}
    </picture>
  );
};
