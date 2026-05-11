import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function ArrowRightIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...props}
    >
      <line x1="3" y1="12" x2="21" y2="12" />
      <polyline points="14 5 21 12 14 19" />
    </svg>
  );
}

export function ArrowDiagonalIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...props}
    >
      <line x1="6" y1="18" x2="18" y2="6" />
      <polyline points="9 6 18 6 18 15" />
    </svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...props}
    >
      <line x1="21" y1="12" x2="3" y2="12" />
      <polyline points="10 5 3 12 10 19" />
    </svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="square"
      aria-hidden="true"
      {...props}
    >
      <line x1="12" y1="3" x2="12" y2="21" />
      <line x1="3" y1="12" x2="21" y2="12" />
    </svg>
  );
}

export function TwitterIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function InstagramIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.7" fill="currentColor" />
    </svg>
  );
}

export function StarMarkIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 50 40" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M 12.329 0 L 22.663 8.829 C 23.277 9.353 23.63 10.122 23.63 10.932 L 23.63 17.586 L 13.296 8.757 C 12.682 8.231 12.328 7.463 12.329 6.654 Z M 12.329 40 L 22.663 31.171 C 23.277 30.645 23.631 29.877 23.63 29.068 L 23.63 22.414 L 13.296 31.243 C 12.682 31.769 12.328 32.537 12.329 33.346 Z M 0 9.31 L 10.194 17.97 C 10.688 18.39 11.314 18.62 11.961 18.62 L 20.181 18.62 L 10.013 9.964 C 9.519 9.543 8.892 9.311 8.243 9.311 L 0.001 9.311 Z M 0 30.69 L 10.131 22.035 C 10.625 21.612 11.254 21.379 11.904 21.379 L 20.206 21.379 L 10.012 30.039 C 9.518 30.459 8.892 30.689 8.245 30.689 L 0 30.689 Z M 37.671 0 L 27.337 8.829 C 26.723 9.355 26.369 10.123 26.37 10.932 L 26.37 17.586 L 36.704 8.757 C 37.318 8.231 37.671 7.463 37.671 6.654 Z M 37.671 40 L 27.337 31.171 C 26.723 30.645 26.369 29.877 26.37 29.068 L 26.37 22.414 L 36.704 31.243 C 37.318 31.767 37.671 32.536 37.671 33.346 Z M 50 9.31 L 39.807 17.97 C 39.314 18.389 38.687 18.62 38.04 18.62 L 29.82 18.62 L 39.988 9.963 C 40.481 9.542 41.108 9.31 41.757 9.31 Z M 50 30.69 L 39.87 22.035 C 39.376 21.612 38.747 21.379 38.097 21.379 L 29.795 21.379 L 39.988 30.039 C 40.483 30.459 41.108 30.689 41.755 30.689 L 50 30.689 Z" />
    </svg>
  );
}

export function FivePointStarIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 12 11.4" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M 2.295 11.4 L 3.27 7.185 L 0 4.35 L 4.32 3.975 L 6 0 L 7.68 3.975 L 12 4.35 L 8.73 7.185 L 9.705 11.4 L 6 9.165 Z" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="square"
      aria-hidden="true"
      {...props}
    >
      <line x1="5" y1="5" x2="19" y2="19" />
      <line x1="19" y1="5" x2="5" y2="19" />
    </svg>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="square"
      aria-hidden="true"
      {...props}
    >
      <line x1="4" y1="11" x2="24" y2="11" />
      <line x1="4" y1="17" x2="24" y2="17" />
    </svg>
  );
}

export function LinkedinIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.13 1.45-2.13 2.94v5.67H9.37V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.45v6.29zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.22.79 24 1.77 24h20.45c.98 0 1.78-.78 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </svg>
  );
}
