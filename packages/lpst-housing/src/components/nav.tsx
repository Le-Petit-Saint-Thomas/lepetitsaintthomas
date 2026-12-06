'use client';

import { motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { useEffect, useState } from 'react';

import { LocaleSwitcher } from '@/components/locale-switcher';
import { SlideUnderline } from '@/components/slide-underline';
import { getContent } from '@/content';
import { Link } from '@/i18n/navigation';

const HAMBURGER_TRANSITION = {
  duration: 0.6,
  ease: [0.65, 0, 0.35, 1] as const,
};

// Sister-site link: this is the gîte/accommodation site; the restaurant lives on
// its own domain. The restaurant's navbar links here, so we mirror that with an
// always-visible link back so guests can hop between the two effortlessly.
const RESTAURANT_URL = 'https://lepetitsaintthomas.com/';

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
  const content = getContent(useLocale());
  const tn = useTranslations('nav');
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [hidden, setHidden] = useState(false);

  // Hide the bar on scroll-down, reveal it on scroll-up. We compare each scroll
  // position with the previous one to derive direction, and never hide while the
  // menu is open or near the very top of the page.
  const { scrollY } = useScroll();
  useMotionValueEvent(scrollY, 'change', (latest) => {
    if (open) {
      setHidden(false);

      return;
    }

    const previous = scrollY.getPrevious() ?? 0;
    const delta = latest - previous;

    // Ignore micro-jitter from trackpads / momentum so a single stray upward
    // pixel doesn't reveal the bar mid-down-scroll (and vice versa).
    if (Math.abs(delta) < 6) {
      return;
    }

    if (delta > 0 && latest > 120) {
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

  return (
    <>
      {/*
        Readability scrim — a soft top-down gradient sitting BEHIND the bar. The
        nav text is solid `cream` (NOT mix-blend-difference): that blend only
        reads on near-pure black/white and washes to mid-grey over busy mid-tone
        photography, which is exactly the contrast failure we're fixing here. A
        plain scrim + fixed cream text is reliable on any background. Fades out
        when the menu opens (the cream panel provides its own contrast) and
        slides away together with the bar on scroll-down.
      */}
      <motion.div
        aria-hidden
        initial={false}
        animate={{ opacity: open ? 0 : 1, y: hidden ? '-100%' : '0%' }}
        transition={{ duration: 0.45, ease: [0.65, 0, 0.35, 1] }}
        className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[120px] bg-gradient-to-b from-black/40 to-transparent md:h-[160px]"
      />

      <motion.nav
        aria-label={tn('primaryAria')}
        initial={false}
        animate={{ y: hidden ? '-100%' : '0%' }}
        transition={{ duration: 0.45, ease: [0.65, 0, 0.35, 1] }}
        className="text-cream fixed inset-x-0 top-0 z-30 flex h-[70px] items-center justify-between px-[14px] py-[20px] md:h-[100px] md:px-[50px] md:py-[30px]"
      >
        <Link
          href="/"
          aria-label={tn('homeAria')}
          className="flex h-[26px] items-center gap-[5px] md:h-[40px] md:gap-[10px]"
          onClick={() => setOpen(false)}
        >
          <Image
            src="/logos/logo-white.svg"
            alt="Le Clos du Petit Saint Thomas"
            width={317}
            height={107}
            priority
            className="h-[26px] w-auto md:h-[40px]"
          />
        </Link>

        <div
          className={`flex items-center gap-[12px] md:gap-[20px] ${
            open ? 'text-ink' : ''
          }`}
        >
          {/*
            Restaurant link — points at the sister restaurant site, sitting next
            to the locale switcher so guests can hop between the two sites. A
            plain <a> because it leaves the Next app entirely; styled as a quiet
            uppercase text link in the same vocabulary as the book CTA. Desktop
            only: on phones the top bar is too tight, so it moves into the
            slide-out menu as its own category (see below).
          */}
          <Link
            href="/sejour-gastronomique-vendee"
            onClick={() => setOpen(false)}
            className="hidden font-sans text-[12px] leading-[12px] font-semibold tracking-[0.02em] uppercase lg:flex lg:text-[14px]"
          >
            <SlideUnderline>{tn('gastronomicStay')}</SlideUnderline>
          </Link>

          <span
            aria-hidden
            className="hidden h-[14px] w-px bg-current opacity-30 lg:block lg:h-[16px]"
          />

          <a
            href={RESTAURANT_URL}
            aria-label={tn('restaurantAria')}
            onClick={() => setOpen(false)}
            className="hidden font-sans text-[12px] leading-[12px] font-semibold tracking-[0.02em] uppercase md:flex lg:text-[14px]"
          >
            <SlideUnderline>{tn('restaurant')}</SlideUnderline>
          </a>

          {/* Slim divider echoing the "/" separators in the locale switcher.
              Pairs with the desktop-only restaurant link, so hidden on phones. */}
          <span
            aria-hidden
            className="hidden h-[14px] w-px bg-current opacity-30 md:block md:h-[16px]"
          />

          <LocaleSwitcher />

          {/* Slim divider echoing the "/" separators in the locale switcher. */}
          <span
            aria-hidden
            className="h-[14px] w-px bg-current opacity-30 md:h-[16px]"
          />

          {/*
            Primary CTA — an outlined pill so it composites cleanly under the
            nav's mix-blend-difference (currentColor only, no opaque fill that
            would invert unpredictably over photography). Sharp corners + an
            arrow that nudges on hover keep it in the editorial slide-underline
            vocabulary used everywhere else.
          */}
          <Link
            href="/book"
            onClick={() => setOpen(false)}
            className="flex items-center border border-current px-[11px] py-[7px] transition-colors duration-300 hover:bg-current/10 md:px-[16px] md:py-[9px]"
          >
            <span className="font-sans text-[12px] leading-[12px] font-semibold tracking-[0.02em] uppercase lg:text-[14px]">
              {tn('bookNow')}
            </span>
          </Link>

          <button
            type="button"
            aria-label={open ? tn('closeMenu') : tn('openMenu')}
            aria-expanded={open}
            aria-controls="primary-menu"
            onClick={() => setOpen((v) => !v)}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            className={`relative h-[30px] w-[40px] cursor-pointer ${
              open ? 'text-ink' : ''
            }`}
          >
            {/*
            Both lines are anchored at the OPEN-state position (centered, 22w) and
            transformed via translate + scaleX + rotate to reach the closed state.
            Animating only `transform` properties keeps everything on the compositor —
            no layout reflows means a perfectly smooth morph at 60fps.
          */}
            {/* Top line — closed: 40w at (0, 9) → open: 22w centered + rotate(45°) */}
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
            {/* Bottom line — closed: 30w at (10, 20) [hover: 15w right-aligned] → open: 22w centered + rotate(-45°) */}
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
      </motion.nav>

      <button
        type="button"
        aria-label={tn('closeMenu')}
        tabIndex={open ? 0 : -1}
        aria-hidden={!open}
        onClick={() => setOpen(false)}
        className={`fixed inset-0 z-20 border-0 bg-transparent p-0 transition-opacity duration-500 ${
          open ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/*
        Bundle's open menu is a right-anchored panel that becomes full-screen on
        narrow mobile viewports (<600). Layout reflows by breakpoint:
        - mobile (<810): single column, Menu first then Hotels, padding 100/30/50,
          panel = full-screen at <600 and 600px right-anchored at 600-810.
        - tablet (810-1199): 600w right panel, padding 50, two columns Hotels|Menu,
          Instrument Serif menu items at 32px.
        - desktop (>=1200): same as tablet but Instrument Serif menu items at 40px,
          section labels 14px, hotel/email/book links 16px.
      */}
      <aside
        id="primary-menu"
        aria-label={tn('siteNavAria')}
        aria-hidden={!open}
        className={`bg-cream text-ink fixed inset-y-0 right-0 z-20 flex w-full max-w-[600px] flex-col items-center justify-center px-[30px] pt-[100px] pb-[50px] transition-transform duration-500 md:px-[50px] md:py-[50px] ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex h-full w-full max-w-[500px] flex-col items-center justify-between gap-[10px] md:gap-[10px]">
          {/*
            Wrapper that vertically centers the Hotels|Menu block on tablet/desktop.
            On mobile this just stacks naturally so space-between handles top/bottom anchoring.
            On tablet+, flex-1 expands to fill available height and centers the inner row.
          */}
          <div className="flex w-full flex-col items-start gap-0 md:flex-1 md:flex-row md:items-center md:justify-center">
            <div className="flex w-full flex-col-reverse gap-[30px] md:flex-row md:items-start md:gap-0">
              {/*
                Restaurant — sister-site category. Mobile only: desktop reaches it
                from the top bar. It's the FIRST child here so that, under
                flex-col-reverse, it renders at the very bottom of the stack —
                i.e. directly below the Accommodations category.
              */}
              <section className="flex w-full flex-col items-start gap-[20px] md:hidden">
                <p className="text-cream-4 font-sans text-[12px] leading-[16.8px] font-normal tracking-[-0.04em]">
                  {tn('restaurant')}
                </p>
                <ul className="flex flex-col items-start gap-[15px]">
                  <li>
                    <Link
                      href="/sejour-gastronomique-vendee"
                      onClick={() => setOpen(false)}
                      className="text-ink font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase"
                    >
                      <SlideUnderline>{tn('gastronomicStay')}</SlideUnderline>
                    </Link>
                  </li>
                  <li>
                    <a
                      href={RESTAURANT_URL}
                      aria-label={tn('restaurantAria')}
                      onClick={() => setOpen(false)}
                      className="text-ink font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase"
                    >
                      <SlideUnderline>{tn('restaurantName')}</SlideUnderline>
                    </a>
                  </li>
                </ul>
              </section>

              <section className="flex w-full flex-col items-start gap-[20px] md:w-1/2">
                <p className="text-cream-4 font-sans text-[12px] leading-[16.8px] font-normal tracking-[-0.04em] lg:text-[14px] lg:leading-[19.6px] lg:tracking-[-0.04em]">
                  {tn('housings')}
                </p>
                <ul className="flex flex-col items-start gap-[15px]">
                  {content.housings.map((h) => (
                    <li key={h.slug}>
                      <Link
                        href={h.href}
                        onClick={() => setOpen(false)}
                        className="text-ink font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
                      >
                        <SlideUnderline>
                          {h.footerName ?? h.name}
                        </SlideUnderline>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="flex w-full flex-col items-start gap-[20px] md:w-1/2">
                <p className="text-cream-4 font-sans text-[12px] leading-[16.8px] font-normal tracking-[-0.04em] lg:text-[14px] lg:leading-[19.6px] lg:tracking-[-0.04em]">
                  {tn('menu')}
                </p>
                <ul className="flex flex-col items-start gap-[10px] md:gap-[14px]">
                  {content.sitemapLinks.map((l) => (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        onClick={() => setOpen(false)}
                        className="text-ink font-serif text-[24px] leading-[24px] font-normal md:text-[32px] md:leading-[32px] lg:text-[40px] lg:leading-[40px]"
                      >
                        <SlideUnderline>{l.label}</SlideUnderline>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>

          {/* Bottom block — Stay Connected label + email as a quiet text link. */}
          <div className="flex w-full flex-col items-stretch gap-[16px] md:gap-[20px]">
            <div className="flex w-full flex-col items-start gap-[10px]">
              <p className="text-cream-4 font-sans text-[12px] leading-[16.8px] font-normal tracking-[-0.04em] lg:text-[14px] lg:leading-[19.6px]">
                {tn('stayConnected')}
              </p>
              <a
                href={content.contact.emailHref}
                onClick={() => setOpen(false)}
                className="text-ink font-sans text-[12px] leading-[12px] font-semibold tracking-[-0.01em] uppercase lg:text-[16px] lg:leading-[16px]"
              >
                <SlideUnderline>{content.contact.email}</SlideUnderline>
              </a>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
