'use client';

import { motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { cn } from 'lpst-ui/lib/utils';
import { useTranslations } from 'next-intl';
import Image from 'next/image';
import { useEffect, useState } from 'react';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { Link } from '@/i18n/navigation';

const HAMBURGER_TRANSITION = {
  duration: 0.6,
  ease: [0.65, 0, 0.35, 1] as const,
};

const BAR_TRANSITION = { duration: 0.45, ease: [0.65, 0, 0.35, 1] as const };

interface NavLink {
  key: string;
  href: string;
  external?: boolean;
}

const LINKS: NavLink[] = [
  { href: '/about', key: 'about' },
  { href: '/restaurant', key: 'restaurant' },
  { href: '/catering', key: 'catering' },
  { href: '/sejour-gastronomique-vendee', key: 'gastronomicStay' },
  {
    external: true,
    href: 'https://leclosdupetitsaintthomas.com/',
    key: 'housing',
  },
  { href: '/menu', key: 'menu' },
];

const getBottomLineAnimation = (open: boolean, hover: boolean) => {
  if (open) {
    return { rotate: -45, scaleX: 1, x: 0, y: 0 };
  }

  return {
    rotate: 0,
    scaleX: hover ? 15 / 22 : 30 / 22,
    x: hover ? 12.5 : 5,
    y: 5.5,
  };
};

export const Nav = () => {
  const t = useTranslations('nav');
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [hidden, setHidden] = useState(false);

  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, 'change', (latest) => {
    if (open) {
      setHidden(false);

      return;
    }

    const previous = scrollY.getPrevious() ?? 0;
    const delta = latest - previous;

    if (Math.abs(delta) < 6) {
      return;
    }

    if (delta > 0 && latest > 140) {
      setHidden(true);
    } else if (delta < 0) {
      setHidden(false);
    }
  });

  useEffect(() => {
    if (!open) {
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  // The bar stays transparent at every scroll position — white text on the dark
  // gradient scrim. The open mobile panel is always cream, so the bar switches
  // to ink (and the orange logo) only while it's open.
  const onLight = open;

  const linkBase =
    'relative font-barlow text-[13px] font-medium uppercase tracking-[0.16em] after:absolute after:-bottom-1 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100';

  // Slide-out panel menu link — Barlow light with an editorial slide-underline.
  const panelLink =
    'relative inline-block w-fit font-barlow text-3xl font-light leading-tight transition-colors duration-300 hover:text-primary after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100';

  // Small sentence-case category label, muted (matches the Clos slide-out).
  const panelLabel =
    'font-barlow text-[13px] font-normal tracking-[-0.01em] text-foreground/45';

  return (
    <>
      {/* Readability scrim behind the bar when it sits over the hero. */}
      <motion.div
        aria-hidden
        initial={false}
        animate={{ opacity: onLight ? 0 : 1, y: hidden ? '-100%' : '0%' }}
        transition={BAR_TRANSITION}
        className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[120px] bg-gradient-to-b from-black/45 to-transparent"
      />

      <motion.header
        initial={false}
        animate={{ y: hidden ? '-100%' : '0%' }}
        transition={BAR_TRANSITION}
        className={cn(
          // z-50 keeps the bar (and its close button) above the open menu panel
          // (z-40); otherwise the cream panel would cover the X.
          'fixed inset-x-0 top-0 z-50 transition-colors duration-500',
          onLight
            ? 'text-foreground bg-transparent'
            : 'bg-transparent text-white'
        )}
      >
        <nav
          aria-label={t('primaryAria')}
          className="mx-auto flex h-[68px] max-w-screen-2xl items-center justify-between px-5 md:h-[88px] md:px-10"
        >
          {/* Bar logo — stays in the bar when the menu opens (like the Clos
              nav), cross-fading to the orange variant over the cream panel. */}
          <Link
            href="/"
            aria-label={t('homeAria')}
            onClick={() => setOpen(false)}
          >
            {/* Two logo variants cross-faded so the wordmark stays legible on
                either background without a layout shift. */}
            <span className="relative block h-8 w-[150px] md:h-10 md:w-[190px]">
              <Image
                src="/logos/logo-blanc.svg"
                alt="Le Petit Saint Thomas"
                fill
                priority
                sizes="190px"
                className={cn(
                  'object-contain object-left transition-opacity duration-500',
                  onLight ? 'opacity-0' : 'opacity-100'
                )}
              />
              <Image
                src="/logos/logo-orange.svg"
                alt=""
                fill
                sizes="190px"
                className={cn(
                  'object-contain object-left transition-opacity duration-500',
                  onLight ? 'opacity-100' : 'opacity-0'
                )}
              />
            </span>
          </Link>

          {/* Desktop links */}
          <div className="hidden items-center gap-7 lg:flex">
            {LINKS.map((l) =>
              l.external ? (
                <a
                  key={l.href}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkBase}
                >
                  {t(l.key)}
                </a>
              ) : (
                <Link key={l.href} href={l.href} className={linkBase}>
                  {t(l.key)}
                </Link>
              )
            )}
            <Link
              href="/offer"
              className={cn(
                'font-barlow border px-4 py-2 text-[12px] font-semibold tracking-[0.16em] uppercase transition-colors duration-300',
                onLight
                  ? 'border-primary text-primary hover:bg-primary hover:text-white'
                  : 'hover:text-foreground border-white text-white hover:bg-white'
              )}
            >
              {t('offer')}
            </Link>
            <Link
              href="/booking"
              className="border-primary bg-primary font-barlow hover:text-primary border px-4 py-2 text-[12px] font-semibold tracking-[0.16em] text-white uppercase transition-colors duration-300 hover:bg-transparent"
            >
              {t('book')}
            </Link>
            <LocaleSwitcher />
          </div>

          {/* Mobile: language picker stays in the bar (like the Clos nav) and
              the hamburger sits beside it. The picker remains visible — same
              spot — when the menu opens. */}
          <div className="ml-auto flex items-center gap-4 lg:hidden">
            <LocaleSwitcher />
            {/* Hamburger — asymmetric lines (top full-width, bottom shorter and
              right-aligned) that morph into a centered X. Animating only
              transform props keeps the whole morph on the compositor at 60fps. */}
            <button
              type="button"
              aria-label={open ? t('closeMenu') : t('openMenu')}
              aria-expanded={open}
              aria-controls="primary-menu"
              onClick={() => setOpen((v) => !v)}
              onMouseEnter={() => setHover(true)}
              onMouseLeave={() => setHover(false)}
              className="relative h-[30px] w-10 cursor-pointer"
            >
              {/* Top line — closed: 40w at (0, -5.5) → open: 22w centered + rotate(45°) */}
              <motion.span
                aria-hidden
                className="absolute block h-px origin-center bg-current"
                style={{ left: 9, top: 14.5, width: 22 }}
                initial={false}
                animate={{
                  rotate: open ? 45 : 0,
                  scaleX: open ? 1 : 40 / 22,
                  x: 0,
                  y: open ? 0 : -5.5,
                }}
                transition={HAMBURGER_TRANSITION}
              />
              {/* Bottom line — closed: 30w right-aligned [hover: 15w] → open: 22w centered + rotate(-45°) */}
              <motion.span
                aria-hidden
                className="absolute block h-px origin-center bg-current"
                style={{ left: 9, top: 14.5, width: 22 }}
                initial={false}
                animate={getBottomLineAnimation(open, hover)}
                transition={HAMBURGER_TRANSITION}
              />
            </button>
          </div>
        </nav>
      </motion.header>

      {/* Mobile overlay + panel */}
      <button
        type="button"
        aria-label={t('closeMenu')}
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        onClick={() => setOpen(false)}
        className={cn(
          'fixed inset-0 z-30 border-0 bg-black/30 p-0 transition-opacity duration-500 lg:hidden',
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
      />
      <aside
        id="primary-menu"
        aria-label={t('siteNavAria')}
        // `inert` (not `aria-hidden`) when closed: it both removes the panel
        // from the a11y tree and pulls its links out of the tab order, so a
        // focused link can never sit inside an aria-hidden ancestor.
        inert={!open}
        className={cn(
          // Full-width cream panel (up to 600), content distributed top→bottom
          // with the actions pinned at the foot — mirrors the Clos nav.
          'bg-cream text-foreground fixed inset-y-0 right-0 z-40 flex w-full max-w-[600px] flex-col justify-between px-7 pt-24 pb-12 transition-transform duration-500 md:px-10 md:pt-28 lg:hidden',
          open ? 'translate-x-0' : 'translate-x-full'
        )}
      >
        {/* Menu — small label + the nav links. */}
        <nav className="flex flex-col gap-5">
          <p className={panelLabel}>{t('panelLabel')}</p>
          <ul className="flex flex-col gap-1.5">
            {LINKS.map((l) => (
              <li key={l.href}>
                {l.external ? (
                  <a
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setOpen(false)}
                    className={panelLink}
                  >
                    {t(l.key)}
                  </a>
                ) : (
                  <Link
                    href={l.href}
                    onClick={() => setOpen(false)}
                    className={panelLink}
                  >
                    {t(l.key)}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>

        {/* Foot — primary actions (language picker lives in the bar). */}
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <Link
              href="/booking"
              onClick={() => setOpen(false)}
              className="border-primary bg-primary font-barlow border px-5 py-3 text-center text-xs font-semibold tracking-[0.18em] text-white uppercase"
            >
              {t('bookTable')}
            </Link>
            <Link
              href="/offer"
              onClick={() => setOpen(false)}
              className="border-primary font-barlow text-primary border px-5 py-3 text-center text-xs font-semibold tracking-[0.18em] uppercase"
            >
              {t('offerExperience')}
            </Link>
          </div>
        </div>
      </aside>
    </>
  );
};
