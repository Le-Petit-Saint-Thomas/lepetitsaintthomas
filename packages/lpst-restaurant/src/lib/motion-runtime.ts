import Lenis from 'lenis';
import { mountMotionEngine } from 'lpst-ui/lib/motion-engine';
import type { MotionEngineController } from 'lpst-ui/lib/motion-engine';

import {
  disarmMotionReveal,
  markMotionRevealReady,
  preserveMotionRevealOnSwap,
} from '@/lib/motion-reveal';

const NAV_HIDE_THRESHOLD = 140;
const NAV_SCROLL_DELTA = 6;

type NavigationKind = 'initial' | 'push' | 'replace' | 'traverse';

interface BeforeSwapEvent extends Event {
  readonly navigationType?: string;
  readonly newDocument: Document;
}

const findHashTarget = (hash: string): HTMLElement | null => {
  if (hash.length <= 1) {
    return null;
  }

  let id = hash.slice(1);

  try {
    id = decodeURIComponent(id);
  } catch {
    // Keep raw fragment if percent-decoding fails.
  }

  return document.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
};

const readNavigationKind = (event: BeforeSwapEvent): NavigationKind => {
  if (
    event.navigationType === 'traverse' ||
    event.navigationType === 'replace' ||
    event.navigationType === 'push'
  ) {
    return event.navigationType;
  }

  return 'push';
};

const isBeforeSwapEvent = (event: Event): event is BeforeSwapEvent =>
  'newDocument' in event && event.newDocument instanceof Document;

const preserveCookieConsent = (newDocument: Document) => {
  const ccMain = document.querySelector('#cc-main');

  if (ccMain && !newDocument.querySelector('#cc-main')) {
    newDocument.body.append(ccMain);
  }

  for (const cls of document.documentElement.classList) {
    if (
      cls.startsWith('cc--') ||
      cls.startsWith('show--') ||
      cls === 'disable--interaction'
    ) {
      newDocument.documentElement.classList.add(cls);
    }
  }
};

const syncDrawerPanel = (
  drawer: HTMLElement | null,
  toggle: HTMLButtonElement | null,
  next: boolean
): void => {
  if (!drawer) {
    return;
  }

  const hadFocusInside =
    !next &&
    document.activeElement instanceof Node &&
    drawer.contains(document.activeElement);

  drawer.classList.toggle('translate-x-0', next);
  drawer.classList.toggle('translate-x-full', !next);
  drawer.inert = !next;

  if (hadFocusInside) {
    toggle?.focus();
  }
};

const mountRestaurantNav = (signal: AbortSignal): (() => void) => {
  const root = document.querySelector<HTMLElement>('[data-site-nav]');

  if (!root) {
    return () => {
      // No nav on page.
    };
  }

  const header = root.querySelector<HTMLElement>('[data-nav-header]');
  const scrim = root.querySelector<HTMLElement>('[data-nav-scrim]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-nav-toggle]');
  const backdrop = root.querySelector<HTMLButtonElement>('[data-nav-backdrop]');
  const drawer = root.querySelector<HTMLElement>('[data-nav-drawer]');
  const logoLight = root.querySelector<HTMLElement>('[data-logo-light]');
  const logoDark = root.querySelector<HTMLElement>('[data-logo-dark]');
  const offerBtn = root.querySelector<HTMLElement>('[data-nav-offer-btn]');

  let isOpen = false;
  let isHidden = false;
  let anchorY = window.scrollY;

  const syncVisibility = () => {
    const translate =
      isHidden && !isOpen ? 'translateY(-100%)' : 'translateY(0%)';

    if (header) {
      header.style.transform = translate;
    }

    if (scrim) {
      scrim.style.transform = translate;
      scrim.style.opacity = isOpen ? '0' : '1';
    }
  };

  const setOpen = (next: boolean) => {
    if (next === isOpen) {
      return;
    }

    isOpen = next;
    root.dataset['open'] = String(next);

    if (next) {
      isHidden = false;
    }

    if (header) {
      header.classList.toggle('text-foreground', next);
      header.classList.toggle('text-white', !next);
    }

    if (offerBtn) {
      offerBtn.classList.toggle('border-primary', next);
      offerBtn.classList.toggle('text-primary', next);
      offerBtn.classList.toggle('hover:bg-primary', next);
      offerBtn.classList.toggle('hover:text-white', next);
      offerBtn.classList.toggle('border-white', !next);
      offerBtn.classList.toggle('text-white', !next);
      offerBtn.classList.toggle('hover:bg-white', !next);
      offerBtn.classList.toggle('hover:text-foreground', !next);
    }

    if (logoLight && logoDark) {
      logoLight.classList.toggle('opacity-0', next);
      logoLight.classList.toggle('opacity-100', !next);
      logoDark.classList.toggle('opacity-100', next);
      logoDark.classList.toggle('opacity-0', !next);
    }

    if (toggle) {
      toggle.setAttribute('aria-expanded', String(next));
      toggle.setAttribute(
        'aria-label',
        next
          ? (root.dataset['closeLabel'] ?? 'Close')
          : (root.dataset['openLabel'] ?? 'Open')
      );
    }

    if (backdrop) {
      backdrop.classList.toggle('opacity-100', next);
      backdrop.classList.toggle('opacity-0', !next);
      backdrop.classList.toggle('pointer-events-none', !next);
      backdrop.tabIndex = next ? 0 : -1;
      backdrop.setAttribute('aria-hidden', String(!next));
    }

    syncDrawerPanel(drawer, toggle, next);

    document.body.style.overflow = next ? 'hidden' : '';

    if (next) {
      window.__lpstScrollLock?.lock();
    } else {
      window.__lpstScrollLock?.unlock();
    }

    syncVisibility();
  };

  toggle?.addEventListener('click', () => setOpen(!isOpen), { signal });
  backdrop?.addEventListener('click', () => setOpen(false), { signal });

  for (const el of root.querySelectorAll('[data-nav-close-trigger]')) {
    el.addEventListener('click', () => setOpen(false), { signal });
  }

  const desktopMedia = window.matchMedia('(min-width: 1024px)');
  desktopMedia.addEventListener(
    'change',
    (event) => {
      if (event.matches && isOpen) {
        setOpen(false);
      }
    },
    { signal }
  );

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && isOpen) {
        setOpen(false);
      }
    },
    { signal }
  );

  window.addEventListener(
    'scroll',
    () => {
      const latest = window.scrollY;

      if (isOpen) {
        anchorY = latest;

        return;
      }

      if (latest <= NAV_HIDE_THRESHOLD) {
        anchorY = latest;

        if (isHidden) {
          isHidden = false;
          syncVisibility();
        }

        return;
      }

      const delta = latest - anchorY;

      if (Math.abs(delta) < NAV_SCROLL_DELTA) {
        return;
      }

      anchorY = latest;

      if (delta > 0 && !isHidden) {
        isHidden = true;
        syncVisibility();
      } else if (delta < 0 && isHidden) {
        isHidden = false;
        syncVisibility();
      }
    },
    { passive: true, signal }
  );

  syncVisibility();

  return () => {
    if (isOpen) {
      setOpen(false);
    }
  };
};

let installed = false;

export const installRestaurantMotionRuntime = () => {
  if (installed) {
    return;
  }

  installed = true;

  let lockCount = 0;
  let lenisInstance: Lenis | null = null;
  let rafId = 0;
  let engine: MotionEngineController | null = null;
  let pageAbort: AbortController | null = null;
  let cleanupNav: (() => void) | null = null;
  let currentPageMounted = false;
  let navigationKind: NavigationKind = 'initial';

  window.__lpstScrollLock = {
    lock: () => {
      lockCount += 1;

      if (lockCount === 1) {
        lenisInstance?.stop();
      }
    },
    unlock: () => {
      if (lockCount === 0) {
        return;
      }

      lockCount -= 1;

      if (lockCount === 0) {
        lenisInstance?.start();
      }
    },
  };

  const teardownPage = () => {
    currentPageMounted = false;

    if (rafId !== 0) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    cleanupNav?.();
    cleanupNav = null;

    pageAbort?.abort();
    pageAbort = null;

    engine?.destroy();
    engine = null;

    lenisInstance?.destroy();
    lenisInstance = null;

    lockCount = 0;
    document.body.style.overflow = '';
  };

  const mountPage = () => {
    if (currentPageMounted) {
      return;
    }

    currentPageMounted = true;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const abort = new AbortController();
    pageAbort = abort;

    try {
      engine = mountMotionEngine({
        align: 'center',
        mobileFactor: 0.4,
      });
    } catch (error) {
      disarmMotionReveal();
      throw error;
    }

    markMotionRevealReady();

    cleanupNav = mountRestaurantNav(abort.signal);

    if (!prefersReducedMotion) {
      const lenis = new Lenis({
        allowNestedScroll: true,
        duration: 1.4,
        lerp: 0.08,
        smoothWheel: true,
        touchMultiplier: 1.4,
        wheelMultiplier: 1,
      });
      lenisInstance = lenis;

      if (lockCount > 0) {
        lenis.stop();
      }

      const shouldResetScroll =
        navigationKind === 'push' || navigationKind === 'replace';

      if (shouldResetScroll) {
        if (window.location.hash.length > 1) {
          const hashTarget = findHashTarget(window.location.hash);

          if (hashTarget) {
            lenis.scrollTo(hashTarget, { force: true, immediate: true });
          }
        } else {
          lenis.scrollTo(0, { force: true, immediate: true });
        }
      }

      engine.markDirty();
      engine.tick();

      const raf = (time: number) => {
        lenis.raf(time);
        engine?.tick();
        rafId = requestAnimationFrame(raf);
      };

      rafId = requestAnimationFrame(raf);
    } else if (
      (navigationKind === 'push' || navigationKind === 'replace') &&
      !window.location.hash
    ) {
      window.scrollTo(0, 0);
    }

    document.addEventListener(
      'click',
      (event) => {
        const { target } = event;

        if (!(target instanceof Element)) {
          return;
        }

        if (target.closest('[data-open-cookie-prefs]')) {
          window.dispatchEvent(new CustomEvent('lpst:open-cookie-preferences'));

          return;
        }

        if (!lenisInstance) {
          return;
        }

        const link = target.closest('a[href^="#"]');

        if (!(link instanceof HTMLAnchorElement)) {
          return;
        }

        const hash = link.getAttribute('href');

        if (!hash || hash === '#') {
          return;
        }

        const dest = findHashTarget(hash);

        if (!dest) {
          return;
        }

        event.preventDefault();
        window.history.replaceState(window.history.state, '', hash);
        lenisInstance.resize();
        lenisInstance.scrollTo(dest);
      },
      { capture: true, signal: abort.signal }
    );
  };

  document.addEventListener('astro:before-swap', (event) => {
    if (isBeforeSwapEvent(event)) {
      navigationKind = readNavigationKind(event);
      preserveCookieConsent(event.newDocument);
      preserveMotionRevealOnSwap(
        event.newDocument,
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } else {
      navigationKind = 'push';
    }

    teardownPage();
  });

  document.addEventListener('astro:page-load', () => {
    mountPage();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountPage(), {
      once: true,
    });
  } else {
    mountPage();
  }
};
