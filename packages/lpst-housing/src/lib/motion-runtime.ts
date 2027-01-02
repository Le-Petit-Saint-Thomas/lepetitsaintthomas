import Lenis from 'lenis';
import { mountMotionEngine } from 'lpst-ui/lib/motion-engine';
import type { MotionEngineController } from 'lpst-ui/lib/motion-engine';

import { trackPageView } from '@/lib/analytics';
import '@/lib/scroll-lock';

const NAV_HIDE_THRESHOLD = 120;
const NAV_SCROLL_DELTA = 6;
const OVERLAY_SELECTOR = '.OsPanierPopIn.os-overlay, .os-overlay-mask';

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

const preventLenis = (node: HTMLElement): boolean => {
  const scroller = node.closest<HTMLElement>(
    '.BlocSupplement, .OverlayDescription, .service-menu-scroll'
  );

  return Boolean(scroller && scroller.scrollHeight > scroller.clientHeight + 1);
};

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

const mountHousingNav = (signal: AbortSignal): (() => void) => {
  const root = document.querySelector<HTMLElement>('[data-housing-nav]');

  if (!root) {
    return () => {
      // No nav on page.
    };
  }

  const bar = root.querySelector<HTMLElement>('[data-nav-bar]');
  const scrim = root.querySelector<HTMLElement>('[data-nav-scrim]');
  const controls = root.querySelector<HTMLElement>('[data-nav-controls]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-nav-toggle]');
  const backdrop = root.querySelector<HTMLButtonElement>('[data-nav-backdrop]');
  const drawer = root.querySelector<HTMLElement>('[data-nav-drawer]');
  const logoLight = root.querySelector<HTMLElement>('[data-logo-light]');
  const logoDark = root.querySelector<HTMLElement>('[data-logo-dark]');
  const isLightTone = root.dataset['tone'] === 'on-light';
  const drawerOverlapsLogoMedia = window.matchMedia('(max-width: 700px)');

  let isOpen = false;
  let isHidden = false;
  let anchorY = window.scrollY;

  const syncLogoContrast = () => {
    if (!logoLight || !logoDark) {
      return;
    }

    const useDarkLogo =
      isLightTone || (isOpen && drawerOverlapsLogoMedia.matches);

    logoLight.classList.toggle('opacity-0', useDarkLogo);
    logoLight.classList.toggle('opacity-100', !useDarkLogo);
    logoDark.classList.toggle('opacity-100', useDarkLogo);
    logoDark.classList.toggle('opacity-0', !useDarkLogo);
  };

  const syncVisibility = () => {
    const translate =
      isHidden && !isOpen ? 'translateY(-100%)' : 'translateY(0%)';

    if (bar) {
      bar.style.transform = translate;
    }

    if (scrim) {
      scrim.style.transform = translate;
      scrim.style.opacity = isOpen ? '0' : '1';
    }
  };

  const syncDrawerDom = (next: boolean) => {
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
      backdrop.tabIndex = -1;
      backdrop.setAttribute('aria-hidden', String(!next));
    }

    if (drawer) {
      drawer.classList.toggle('translate-x-0', next);
      drawer.classList.toggle('translate-x-full', !next);
      drawer.setAttribute('aria-hidden', String(!next));
      drawer.inert = !next;
    }
  };

  const setOpen = (next: boolean, options: { restoreFocus?: boolean } = {}) => {
    if (next === isOpen) {
      return;
    }

    const focusWasInDrawer =
      drawer !== null && drawer.contains(document.activeElement);

    isOpen = next;
    root.dataset['open'] = String(next);

    if (next) {
      isHidden = false;
    }

    if (!isLightTone) {
      controls?.classList.toggle('text-ink', next);
      toggle?.classList.toggle('text-ink', next);
    }

    syncLogoContrast();
    syncDrawerDom(next);
    document.body.style.overflow = next ? 'hidden' : '';

    if (next) {
      window.__lpstScrollLock?.lock();
      const firstFocusable = drawer?.querySelector<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    } else {
      window.__lpstScrollLock?.unlock();

      if (options.restoreFocus === true || focusWasInDrawer) {
        toggle?.focus();
      }
    }

    syncVisibility();
  };

  toggle?.addEventListener('click', () => setOpen(!isOpen), { signal });
  backdrop?.addEventListener(
    'click',
    () => setOpen(false, { restoreFocus: true }),
    { signal }
  );

  for (const el of root.querySelectorAll('[data-nav-close-trigger]')) {
    el.addEventListener('click', () => setOpen(false), { signal });
  }

  drawerOverlapsLogoMedia.addEventListener('change', syncLogoContrast, {
    signal,
  });

  window.addEventListener(
    'keydown',
    (event) => {
      if (!isOpen) {
        return;
      }

      if (event.key === 'Escape') {
        setOpen(false, { restoreFocus: true });

        return;
      }

      if (event.key === 'Tab' && drawer) {
        const focusables = [
          ...(toggle ? [toggle] : []),
          ...drawer.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          ),
        ].filter((el) => el.offsetParent !== null);

        if (focusables.length === 0) {
          return;
        }

        const [first] = focusables;
        const last = focusables.at(-1);

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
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

  syncLogoContrast();
  syncVisibility();

  return () => {
    if (isOpen) {
      setOpen(false);
    }
  };
};

let installed = false;

export const installHousingMotionRuntime = () => {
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
  let openProObserver: MutationObserver | null = null;
  let openProOverlayLocked = false;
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

    openProObserver?.disconnect();
    openProObserver = null;

    if (openProOverlayLocked) {
      openProOverlayLocked = false;
      window.__lpstScrollLock?.unlock();
    }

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

    if (window.__lpstMotionFailsafeTimer !== undefined) {
      clearTimeout(window.__lpstMotionFailsafeTimer);
      delete window.__lpstMotionFailsafeTimer;
    }

    if (prefersReducedMotion) {
      delete document.documentElement.dataset['motionReveal'];
    } else if (document.documentElement.dataset['motionReveal'] === 'pending') {
      document.documentElement.dataset['motionReveal'] = 'armed';
    }

    const abort = new AbortController();
    pageAbort = abort;

    if (document.body.dataset['openproGuard'] === 'true') {
      const syncOverlayLock = () => {
        const open = document.querySelector(OVERLAY_SELECTOR) !== null;

        if (open && !openProOverlayLocked) {
          openProOverlayLocked = true;
          window.__lpstScrollLock?.lock();
        } else if (!open && openProOverlayLocked) {
          openProOverlayLocked = false;
          window.__lpstScrollLock?.unlock();
        }
      };

      openProObserver = new MutationObserver(syncOverlayLock);
      openProObserver.observe(document.body, {
        attributeFilter: ['class'],
        attributes: true,
        childList: true,
        subtree: true,
      });
      syncOverlayLock();
    }

    engine = mountMotionEngine({
      align: 'top',
      mobileFactor: 0.27,
    });

    cleanupNav = mountHousingNav(abort.signal);

    if (!prefersReducedMotion) {
      const lenis = new Lenis({
        allowNestedScroll: true,
        duration: 1.4,
        lerp: 0.08,
        prevent: (node) => preventLenis(node),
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

        if (target.closest('[data-cc="show-preferencesModal"]')) {
          event.preventDefault();
          event.stopImmediatePropagation();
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
    if (document.body.dataset['openproGuard'] === 'true') {
      window.__lpstOpenProStale = true;

      for (const node of document.querySelectorAll(OVERLAY_SELECTOR)) {
        node.remove();
      }
    }

    if (isBeforeSwapEvent(event)) {
      navigationKind = readNavigationKind(event);
      preserveCookieConsent(event.newDocument);

      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        event.newDocument.documentElement.dataset['motionReveal'] = 'armed';
      }
    } else {
      navigationKind = 'push';
    }

    teardownPage();
  });

  document.addEventListener('astro:page-load', () => {
    mountPage();

    if (navigationKind !== 'initial') {
      trackPageView();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => mountPage(), {
      once: true,
    });
  } else {
    mountPage();
  }
};
