/**
 * Global ref-counted scroll-lock bridge shared between the vanilla Lenis
 * initializer in BaseLayout.astro and any interactive React island modal
 * (e.g. ServiceMenuPopup) or third-party overlay (OpenPro popups).
 */
export interface ScrollLockApi {
  readonly lock: () => void;
  readonly unlock: () => void;
}

declare global {
  interface Window {
    __lpstOpenProCssGuardInstalled?: boolean;
    __lpstScrollLock?: ScrollLockApi;
  }
}

export const lockPageScroll = (): void => {
  if (typeof window !== 'undefined') {
    window.__lpstScrollLock?.lock();
  }
};

export const unlockPageScroll = (): void => {
  if (typeof window !== 'undefined') {
    window.__lpstScrollLock?.unlock();
  }
};
