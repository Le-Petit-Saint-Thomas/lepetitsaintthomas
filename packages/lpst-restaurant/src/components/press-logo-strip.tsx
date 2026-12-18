import { useEffect, useRef, useState } from 'react';

import { ResponsivePicture } from '@/components/responsive-picture';

export interface PressLogo {
  readonly alt: string;
  readonly h?: string;
  readonly href?: string;
  readonly links?: readonly { readonly href: string; readonly label: string }[];
  readonly src: string;
}

const baseImgClass =
  'w-auto opacity-60 grayscale transition duration-300 hover:opacity-100 hover:grayscale-0';

const LogoImg = ({ logo }: { readonly logo: PressLogo }) => (
  <ResponsivePicture
    src={logo.src}
    alt={logo.alt}
    sizes="160px"
    className={`${logo.h ?? 'h-8 md:h-10'} ${baseImgClass}`}
  />
);

const PressLogoMenu = ({ logo }: { readonly logo: PressLogo }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const onDown = (e: MouseEvent) => {
      if (
        ref.current &&
        e.target instanceof Node &&
        !ref.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`${logo.alt} — voir les articles`}
        className="block cursor-pointer appearance-none border-0 bg-transparent p-0"
      >
        <LogoImg logo={logo} />
      </button>
      {open ? (
        <div className="border-foreground/10 absolute top-[calc(100%+14px)] left-1/2 z-20 w-[min(20rem,80vw)] -translate-x-1/2 border bg-white p-1.5 shadow-xl">
          <span
            aria-hidden
            className="border-foreground/10 absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 border-t border-l bg-white"
          />
          <ul className="relative flex flex-col">
            {(logo.links ?? []).map((l) => (
              <li key={l.href}>
                <a
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-barlow text-foreground/80 hover:bg-cream hover:text-primary block px-3 py-2 text-[13px] leading-snug font-light transition-colors"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

export const PressLogoStrip = ({
  logos,
}: {
  readonly logos: readonly PressLogo[];
}) => (
  <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center gap-x-12 gap-y-8">
    {logos.map((logo) =>
      logo.links && logo.links.length > 0 ? (
        <PressLogoMenu key={logo.src} logo={logo} />
      ) : (
        <a
          key={logo.src}
          href={logo.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={logo.alt}
          className="block"
        >
          <LogoImg logo={logo} />
        </a>
      )
    )}
  </div>
);
