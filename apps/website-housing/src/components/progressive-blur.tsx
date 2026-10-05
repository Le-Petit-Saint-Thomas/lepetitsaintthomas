/**
 * Framer "progressive blur" layer, replicated from the bundle's banner footer.
 * A stack of 8 absolutely-positioned divs, each applying an increasing
 * backdrop-filter blur masked to a sliding band, so the blur ramps smoothly from
 * 0 at the top of the region to ~10px at the very bottom (legibility scrim behind
 * the subtitle). Heights/bands are percentages so it scales with the banner.
 */
const LAYERS: { blur: number; mask: string }[] = [
  {
    blur: 0.078125,
    mask: 'linear-gradient(rgba(0,0,0,0) 0%, rgb(0,0,0) 12.5%, rgb(0,0,0) 25%, rgba(0,0,0,0) 37.5%)',
  },
  {
    blur: 0.15625,
    mask: 'linear-gradient(rgba(0,0,0,0) 12.5%, rgb(0,0,0) 25%, rgb(0,0,0) 37.5%, rgba(0,0,0,0) 50%)',
  },
  {
    blur: 0.3125,
    mask: 'linear-gradient(rgba(0,0,0,0) 25%, rgb(0,0,0) 37.5%, rgb(0,0,0) 50%, rgba(0,0,0,0) 62.5%)',
  },
  {
    blur: 0.625,
    mask: 'linear-gradient(rgba(0,0,0,0) 37.5%, rgb(0,0,0) 50%, rgb(0,0,0) 62.5%, rgba(0,0,0,0) 75%)',
  },
  {
    blur: 1.25,
    mask: 'linear-gradient(rgba(0,0,0,0) 50%, rgb(0,0,0) 62.5%, rgb(0,0,0) 75%, rgba(0,0,0,0) 87.5%)',
  },
  {
    blur: 2.5,
    mask: 'linear-gradient(rgba(0,0,0,0) 62.5%, rgb(0,0,0) 75%, rgb(0,0,0) 87.5%, rgba(0,0,0,0) 100%)',
  },
  {
    blur: 5,
    mask: 'linear-gradient(rgba(0,0,0,0) 75%, rgb(0,0,0) 87.5%, rgb(0,0,0) 100%)',
  },
  { blur: 10, mask: 'linear-gradient(rgba(0,0,0,0) 87.5%, rgb(0,0,0) 100%)' },
];

export const ProgressiveBlur = ({ className }: { className?: string }) => (
  <div
    className={`pointer-events-none absolute inset-x-0 bottom-0 z-[1] h-1/4 ${className ?? ''}`}
    aria-hidden
  >
    {LAYERS.map((l, i) => (
      <div
        key={i}
        className="absolute inset-0"
        style={{
          WebkitBackdropFilter: `blur(${l.blur}px)`,
          WebkitMaskImage: l.mask,
          backdropFilter: `blur(${l.blur}px)`,
          maskImage: l.mask,
        }}
      />
    ))}
  </div>
);
