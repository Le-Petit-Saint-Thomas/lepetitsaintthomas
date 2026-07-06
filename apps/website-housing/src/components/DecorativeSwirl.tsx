type Props = {
  className?: string;
  width?: number;
  height?: number;
  opacity?: number;
};

/**
 * Subtle hand-drawn line-art swirl reminiscent of the Framer original.
 * Two intertwining curves with low opacity for a watermark feel.
 */
export function DecorativeSwirl({ className, width = 720, height = 720, opacity = 0.18 }: Props) {
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox="0 0 720 720"
      fill="none"
      stroke="currentColor"
      strokeWidth="0.8"
      strokeLinecap="round"
      aria-hidden="true"
      style={{ opacity }}
    >
      <path d="M180 540 C 100 460, 100 320, 200 240 C 300 160, 460 200, 520 320 C 580 440, 480 560, 360 560 C 240 560, 160 460, 200 360 C 240 260, 380 240, 460 320 C 540 400, 500 540, 380 540" />
      <path d="M280 600 C 200 540, 180 380, 280 300 C 380 220, 540 280, 580 400 C 620 520, 500 620, 380 600 C 260 580, 220 480, 280 400" />
      <path d="M360 660 C 260 620, 200 500, 240 380 C 280 260, 420 220, 540 280" />
      <circle cx="360" cy="360" r="280" strokeDasharray="0.5 6" strokeWidth="0.5" />
    </svg>
  );
}
