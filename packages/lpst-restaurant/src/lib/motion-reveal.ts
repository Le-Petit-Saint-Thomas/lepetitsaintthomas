export const MOTION_REVEAL_ATTR = 'data-motion-reveal';
export const MOTION_REVEAL_PENDING = 'pending';
export const MOTION_REVEAL_READY = 'ready';
export const MOTION_REVEAL_FAILSAFE_MS = 1500;

export const MOTION_REVEAL_BOOTSTRAP_SCRIPT = `(function () {
  var root = document.documentElement;
  if (root.getAttribute('${MOTION_REVEAL_ATTR}') === '${MOTION_REVEAL_READY}') return;
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  } catch (e) {}
  root.setAttribute('${MOTION_REVEAL_ATTR}', '${MOTION_REVEAL_PENDING}');
  if (window.__lpstMotionFailsafe !== undefined) {
    window.clearTimeout(window.__lpstMotionFailsafe);
  }
  window.__lpstMotionFailsafe = window.setTimeout(function () {
    window.__lpstMotionFailsafe = undefined;
    if (root.getAttribute('${MOTION_REVEAL_ATTR}') === '${MOTION_REVEAL_PENDING}') {
      root.removeAttribute('${MOTION_REVEAL_ATTR}');
    }
  }, ${String(MOTION_REVEAL_FAILSAFE_MS)});
})();`;

export interface MotionRevealDocument {
  readonly documentElement: {
    readonly getAttribute: (name: string) => string | null;
    readonly removeAttribute: (name: string) => void;
    readonly setAttribute: (name: string, value: string) => void;
  };
}

export interface MotionRevealWindow {
  __lpstMotionFailsafe?: number;
  readonly clearTimeout: (id: number | undefined) => void;
}

export const clearMotionRevealFailsafe = (
  win: MotionRevealWindow = window
): void => {
  if (win.__lpstMotionFailsafe !== undefined) {
    win.clearTimeout(win.__lpstMotionFailsafe);
    win.__lpstMotionFailsafe = undefined;
  }
};

export const markMotionRevealReady = (
  doc: MotionRevealDocument = document,
  win: MotionRevealWindow = window
): boolean => {
  clearMotionRevealFailsafe(win);

  const root = doc.documentElement;
  const current = root.getAttribute(MOTION_REVEAL_ATTR);

  if (current === MOTION_REVEAL_PENDING || current === MOTION_REVEAL_READY) {
    root.setAttribute(MOTION_REVEAL_ATTR, MOTION_REVEAL_READY);

    return true;
  }

  return false;
};

export const disarmMotionReveal = (
  doc: MotionRevealDocument = document,
  win: MotionRevealWindow = window
): void => {
  clearMotionRevealFailsafe(win);
  doc.documentElement.removeAttribute(MOTION_REVEAL_ATTR);
};

export const preserveMotionRevealOnSwap = (
  newDocument: MotionRevealDocument,
  prefersReducedMotion: boolean
): void => {
  if (prefersReducedMotion) {
    newDocument.documentElement.removeAttribute(MOTION_REVEAL_ATTR);

    return;
  }

  newDocument.documentElement.setAttribute(
    MOTION_REVEAL_ATTR,
    MOTION_REVEAL_READY
  );
};
