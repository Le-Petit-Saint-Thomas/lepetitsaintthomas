'use client';

import Lenis from 'lenis';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';

/**
 * Reusable scroll-lock API. `lock()`/`unlock()` are ref-counted so nested
 * locks (e.g. an OpenPro "?" popover opening on top of the suppléments modal)
 * compose: the page stays locked until the LAST holder unlocks.
 */
interface ScrollLockApi {
  lock: () => void;
  unlock: () => void;
}

const ScrollLockContext = createContext<ScrollLockApi | null>(null);

/** Hook for any modal/overlay to lock the page while it's open. */
export const useScrollLock = (): ScrollLockApi => {
  const ctx = useContext(ScrollLockContext);

  if (!ctx) {
    throw new Error('useScrollLock must be used inside <SmoothScrollProvider>');
  }

  return ctx;
};

/**
 * Lenis `prevent` predicate for the OpenPro popups (mounted at <body>). Lenis
 * evaluates this BEFORE its is-stopped branch; returning true bails WITHOUT
 * preventDefault, so the gesture scrolls the popup natively even while
 * lenis.stop() has frozen the page.
 *
 * Bail ONLY when the gesture starts inside one of the popups' designated
 * scrollers — `.BlocSupplement` (suppléments modal list) / `.OverlayDescription`
 * ("?" popover body) — AND that scroller actually overflows. Both blanket
 * variants are proven broken on real iOS WebKit:
 *  - always bailing (`closest('.os-overlay')` / data-lenis-prevent) lets a
 *    FITTING popup's gestures fall through to the native page scroll → the
 *    /book page scrolls behind the open popup;
 *  - never bailing means lenis.stop()'s preventDefault eats the touchmove →
 *    an OVERFLOWING list "can't scroll".
 * Overflowing → bail → native scroll; `overscroll-behavior: contain` holds the
 * edges (iOS only honors it on a genuinely scrollable element). Fitting → no
 * bail → preventDefault → page frozen.
 *
 * Everything else in a popup (pinned title, totals, footer, the backdrop
 * `.os-overlay-mask`) must NOT bail, so those drags hit lenis.stop()'s
 * preventDefault; `touch-action:none` on the mask (openpro.css) is the
 * browser-level belt. The empty init shell (.OsPanierPopIn.CssCustom.Attente)
 * contains no scroller, so it's excluded too.
 */
const preventLenis = (node: HTMLElement): boolean => {
  const scroller = node.closest<HTMLElement>(
    '.BlocSupplement, .OverlayDescription, .service-menu-scroll'
  );

  return !!scroller && scroller.scrollHeight > scroller.clientHeight + 1;
};

/**
 * Bridges the vendor OpenPro popups (mounted at <body>, OUTSIDE the React tree)
 * to the scroll-lock API. A single <body> MutationObserver watches for any
 * `.OsPanierPopIn.os-overlay` or `.os-overlay-mask` appearing/disappearing —
 * crucially it reacts to the `os-overlay` CLASS being ADDED to an already-present
 * node (the vendor reuses a pre-created shell), not only to node insertion, by
 * subscribing to both childList and class attribute mutations. We diff a single
 * boolean (any overlay present?) and call lock()/unlock() on the edges only, so
 * the popover-over-modal case never double-locks or prematurely unlocks.
 */
const OpenProOverlayLock = () => {
  const { lock, unlock } = useScrollLock();

  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    // Every open overlay the vendor mounts at <body>: the suppléments modal, the
    // "?" info popover (which can sit ON TOP of the modal), and the backdrop mask.
    const OVERLAY_SELECTOR = '.OsPanierPopIn.os-overlay, .os-overlay-mask';

    let locked = false;

    const sync = () => {
      // Lock on "any overlay present?" — counts the modal, the "?" popover AND
      // the backdrop mask. Closing the popover while the modal is still open
      // keeps this true, so we only unlock on the LAST close.
      const open = document.querySelector(OVERLAY_SELECTOR) !== null;

      // Deliberately NO data-lenis-prevent stamping here: Lenis's attribute
      // check is an unconditional bail, so a stamped panel that happens to FIT
      // (nothing to scroll) would let the gesture fall through to the native
      // page scroll — the page scrolls behind the open popup (verified on the
      // real iOS simulator). Scroll routing is owned solely by the
      // can-it-actually-scroll `prevent` predicate (see preventLenis above).

      if (open && !locked) {
        locked = true;
        lock();
      } else if (!open && locked) {
        locked = false;
        unlock();
      }
    };

    const observer = new MutationObserver(sync);
    // childList+subtree: the vendor inserts/removes the modal & mask nodes.
    // attributes+class: the `os-overlay` class is ADDED to a pre-created empty
    // shell (.OsPanierPopIn.CssCustom.Attente) rather than a fresh node, so we
    // must catch the class mutation, not only node insertion.
    observer.observe(document.body, {
      attributeFilter: ['class'],
      attributes: true,
      childList: true,
      subtree: true,
    });

    // catch an overlay already open at mount
    sync();

    return () => {
      observer.disconnect();

      // Balance our own lock on unmount / route change so the page never stays
      // frozen if we tear down while an overlay is still on screen.
      if (locked) {
        locked = false;
        unlock();
      }
    };
  }, [lock, unlock]);

  return null;
};

export const SmoothScrollProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const lenisRef = useRef<Lenis | null>(null);
  // Live across renders/events without re-creating Lenis.
  const lockCountRef = useRef(0);

  useEffect(() => {
    const lenis = new Lenis({
      // Generic fallback for any other nested scroller. NOT sufficient for the
      // OpenPro popups on iOS WebKit (hasNestedScroll misses their overflowing
      // scrollers there — hence the explicit predicate above), but harmless and
      // useful for future in-page scrollables.
      allowNestedScroll: true,
      duration: 1.4,
      lerp: 0.08,
      // Read live on every wheel/touch event by Lenis BEFORE its is-stopped
      // check. Returning true makes Lenis bail out of the gesture entirely —
      // it does NOT call preventDefault(), so the browser scrolls the popup
      // natively. This is what lets the popup scroll even while lenis.stop()
      // has locked the page (stop() otherwise preventDefaults every gesture).
      prevent: (node) => preventLenis(node),
      smoothWheel: true,
      touchMultiplier: 1.4,
      wheelMultiplier: 1,
    });

    lenisRef.current = lenis;

    // The bridge component (<OpenProOverlayLock/>) is a child, so its effect —
    // and any lock() it fires — runs BEFORE this one creates Lenis. Apply a
    // pending lock now so an overlay open before Lenis existed still freezes.
    if (lockCountRef.current > 0) {
      lenis.stop();
    }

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
      lockCountRef.current = 0;
    };
  }, []);

  const lock = useCallback(() => {
    lockCountRef.current += 1;

    // First holder locks the page: lenis.stop() preventDefaults wheel/touch
    // that the `prevent` predicate doesn't bail for. (No overflow:clip on
    // <html> — that froze every popup's inner touch-scroll on iOS WebKit.)
    if (lockCountRef.current === 1) {
      lenisRef.current?.stop();
    }
  }, []);

  const unlock = useCallback(() => {
    if (lockCountRef.current === 0) {
      return;
    }

    lockCountRef.current -= 1;

    // Resume smooth scrolling only once the LAST overlay has closed.
    // lenis.start() restores from the same scroll position (no jump): with
    // autoToggle off, stop() only sets a flag + the lenis-stopped class, it
    // never alters scrollTop. (globals.css uses that class for the
    // desktop-only overflow:clip lock — see the comment there.)
    if (lockCountRef.current === 0) {
      lenisRef.current?.start();
    }
  }, []);

  const api = useMemo<ScrollLockApi>(() => ({ lock, unlock }), [lock, unlock]);

  return (
    <ScrollLockContext.Provider value={api}>
      <OpenProOverlayLock />
      {children}
    </ScrollLockContext.Provider>
  );
};
