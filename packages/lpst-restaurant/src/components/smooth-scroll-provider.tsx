'use client';

import Lenis from 'lenis';
// next/navigation (not @/i18n/navigation) on purpose: we need the full,
// locale-prefixed pathname for change *detection* so a locale switch
// (e.g. /en/about → /about) also counts as a navigation. We're not building a
// link here, so the locale-stripping next-intl variant would miss those.
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Lenis smooth-scroll for the App Router tree. Mounted once in app/layout.tsx.
 * Kept intentionally minimal (just the rAF loop) — no scroll-lock plumbing,
 * which the restaurant homepage doesn't need yet.
 */
export const SmoothScrollProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const lenisRef = useRef<Lenis | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    // Respect users who prefer reduced motion — skip smoothing entirely.
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const lenis = new Lenis({
      allowNestedScroll: true,
      duration: 1.4,
      lerp: 0.08,
      smoothWheel: true,
      touchMultiplier: 1.4,
      wheelMultiplier: 1,
    });

    lenisRef.current = lenis;

    let rafId = 0;

    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };

    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Reset to the top of the page on client-side navigations. Lenis owns the
  // scroll position, and while it's mid-momentum its rAF loop overrides Next's
  // native scroll-to-top — so the new page can land scrolled halfway down.
  // Reset Lenis explicitly; `immediate` cancels any in-flight momentum.
  const previousPathname = useRef(pathname);
  useEffect(() => {
    // Don't fight the initial load (preserve browser scroll restoration and
    // #anchor deep-links); only act on subsequent route changes.
    if (previousPathname.current === pathname) {
      return;
    }

    previousPathname.current = pathname;

    // Let in-page #anchor links scroll to their target instead of the top.
    if (typeof window !== 'undefined' && window.location.hash) {
      return;
    }

    const lenis = lenisRef.current;

    if (lenis) {
      lenis.scrollTo(0, { force: true, immediate: true });
    } else {
      // Reduced-motion path (no Lenis): native reset already works, but make it
      // explicit so behaviour matches.
      window.scrollTo(0, 0);
    }
  }, [pathname]);

  return children;
};
