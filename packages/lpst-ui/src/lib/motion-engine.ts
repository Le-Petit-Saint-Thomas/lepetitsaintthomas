export interface MotionEngineDefaults {
  readonly align: 'top' | 'center';
  readonly mobileFactor: number;
  readonly slope?: number;
  readonly tabletFactor?: number;
}

export interface MotionEngineController {
  readonly destroy: () => void;
  readonly markDirty: () => void;
  readonly tick: () => void;
}

export interface ParallaxParams {
  readonly align: 'top' | 'center';
  readonly clipHeight: number;
  readonly fromYOverride?: number;
  readonly mobileFactor: number;
  readonly overflowOverride?: number;
  readonly rectTop: number;
  readonly slope: number;
  readonly tabletFactor: number;
  readonly toYOverride?: number;
  readonly viewportHeight: number;
  readonly viewportWidth: number;
}

export interface ParallaxState {
  readonly bottomPx: number;
  readonly progress: number;
  readonly topPx: number;
  readonly y: number;
}

export interface ScrollRotateParams {
  readonly elementHeight: number;
  readonly end: number;
  readonly rectTop: number;
  readonly start: number;
  readonly startRotate: number;
  readonly startY: number;
  readonly viewportHeight: number;
}

export interface ScrollRotateState {
  readonly progress: number;
  readonly rotate: number;
  readonly y: number;
}

export interface ServiceRowState {
  readonly progress: number;
  readonly scale: number;
  readonly y: number;
}

export interface InnerHeroState {
  readonly bgOpacity: number;
  readonly progress: number;
  readonly translateYPercent: number;
}

const DEFAULT_SLOPE = 0.111;
const DEFAULT_TABLET_FACTOR = 1.1;
const REVEAL_THRESHOLDS = [
  0, 0.01, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 0.75, 1,
];

export const clamp01 = (value: number): number => {
  if (!Number.isFinite(value)) {
    return 0;
  }

  if (value <= 0) {
    return 0;
  }

  if (value >= 1) {
    return 1;
  }

  return value;
};

export const mapRange = (
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number => {
  if (inMax === inMin) {
    return outMin;
  }

  const t = clamp01((value - inMin) / (inMax - inMin));

  return outMin + t * (outMax - outMin);
};

export const computeBreakpointFactor = (
  viewportWidth: number,
  tabletFactor: number,
  mobileFactor: number
): number => {
  if (viewportWidth >= 1200) {
    return 1;
  }

  if (viewportWidth >= 810) {
    return tabletFactor;
  }

  return mobileFactor;
};

export const computeScrollProgress = (
  rectTop: number,
  elementHeight: number,
  viewportHeight: number
): number => {
  const span = viewportHeight + elementHeight;

  if (span <= 0) {
    return 0;
  }

  return clamp01((viewportHeight - rectTop) / span);
};

const computeParallaxBounds = (params: {
  readonly align: 'top' | 'center';
  readonly clipHeight: number;
  readonly fromY: number;
  readonly overflowOverride?: number;
  readonly toY: number;
}) => {
  const baseOverflow = Math.max(
    0,
    params.overflowOverride ?? Math.round(0.05 * params.clipHeight)
  );
  const requiredBleed = Math.ceil(
    Math.max(Math.abs(params.fromY), Math.abs(params.toY))
  );

  if (params.align === 'center') {
    const halfBleed = Math.max(baseOverflow / 2, requiredBleed);
    const edge = halfBleed > 0 ? -halfBleed : 0;

    return { bottomPx: edge, topPx: edge };
  }

  const bottomBleed = Math.max(baseOverflow, requiredBleed);

  return {
    bottomPx: bottomBleed > 0 ? -bottomBleed : 0,
    topPx: requiredBleed > 0 ? -requiredBleed : 0,
  };
};

export const computeParallaxState = (params: ParallaxParams): ParallaxState => {
  const bpFactor = computeBreakpointFactor(
    params.viewportWidth,
    params.tabletFactor,
    params.mobileFactor
  );
  const effectiveSlope = params.slope * bpFactor;
  const fromY =
    params.fromYOverride ?? -(effectiveSlope * params.viewportHeight);
  const toY = params.toYOverride ?? effectiveSlope * params.clipHeight;
  const { bottomPx, topPx } = computeParallaxBounds({
    align: params.align,
    clipHeight: params.clipHeight,
    fromY,
    overflowOverride: params.overflowOverride,
    toY,
  });
  const progress = computeScrollProgress(
    params.rectTop,
    params.clipHeight,
    params.viewportHeight
  );
  const y = fromY + progress * (toY - fromY);

  return { bottomPx, progress, topPx, y };
};

export const computeScrollRotateState = (
  params: ScrollRotateParams
): ScrollRotateState => {
  const progress = computeScrollProgress(
    params.rectTop,
    params.elementHeight,
    params.viewportHeight
  );

  return {
    progress,
    rotate: mapRange(progress, params.start, params.end, params.startRotate, 0),
    y: mapRange(progress, params.start, params.end, params.startY, 0),
  };
};

export const computeServiceRowState = (
  rectTop: number,
  elementHeight: number,
  viewportHeight: number
): ServiceRowState => {
  const progress = computeScrollProgress(
    rectTop,
    elementHeight,
    viewportHeight
  );

  return {
    progress,
    scale: mapRange(progress, 0, 0.31, 1.08, 1),
    y: mapRange(progress, 0, 0.31, -95, 0),
  };
};

export const computeInnerHeroState = (
  scrollY: number,
  headerHeight: number
): InnerHeroState => {
  const progress = headerHeight > 0 ? clamp01(scrollY / headerHeight) : 0;

  return {
    bgOpacity: mapRange(progress, 0, 0.9, 1, 0),
    progress,
    translateYPercent: mapRange(progress, 0, 1, 0, 90),
  };
};

export const computeEffectiveThreshold = (
  amount: number,
  elementHeight: number,
  viewportHeight: number
): number => {
  const clamped = clamp01(amount);

  if (clamped === 0 || elementHeight <= 0 || viewportHeight <= 0) {
    return clamped;
  }

  if (elementHeight <= viewportHeight) {
    return clamped;
  }

  const maxReachable = (viewportHeight * 0.85) / elementHeight;

  return Math.min(clamped, Math.max(0.01, maxReachable));
};

const parseOptionalNumber = (raw: string | undefined): number | undefined => {
  if (raw === undefined || raw === '') {
    return undefined;
  }

  const parsed = Number(raw);

  return Number.isFinite(parsed) ? parsed : undefined;
};

const defaultRevealAmount = (kind: string | undefined): number => {
  switch (kind) {
    case 'image': {
      return 0;
    }
    case 'blur':
    case 'blur-words': {
      return 0.4;
    }
    case 'stagger-fade':
    case 'stagger-fade-up': {
      return 0.2;
    }
    default: {
      return 0.3;
    }
  }
};

const defaultRevealMargin = (kind: string | undefined): string =>
  kind === 'image' ? '0px 0px -10% 0px' : '0px';

const markRevealed = (el: HTMLElement) => {
  el.dataset['revealed'] = 'true';
};

interface ParallaxNode {
  readonly align: 'top' | 'center';
  clipHeight: number;
  readonly fromYOverride?: number;
  lastBottom: string;
  lastTop: string;
  lastTransform: string;
  readonly layer: HTMLElement;
  readonly mobileFactor: number;
  readonly outer: HTMLElement;
  readonly overflowOverride?: number;
  readonly slope: number;
  readonly tabletFactor: number;
  readonly toYOverride?: number;
}

interface ScrollRotateNode {
  readonly end: number;
  lastTransform: string;
  readonly start: number;
  readonly startRotate: number;
  readonly startY: number;
  readonly target: HTMLElement;
  readonly wrapper: HTMLElement;
}

interface ServiceRowNode {
  readonly imgWrap: HTMLElement | null;
  readonly inner: HTMLElement;
  lastImgTransform: string;
  lastRowTransform: string;
  readonly wrapper: HTMLElement;
}

interface InnerHeroNode {
  readonly bg: HTMLElement | null;
  readonly header: HTMLElement;
  lastBgOpacity: string;
  lastTransform: string;
}

interface RevealGroupItem {
  readonly amount: number;
  readonly el: HTMLElement;
}

const createRevealObserver = (
  rootMargin: string,
  entries: readonly RevealGroupItem[],
  onReveal: (el: HTMLElement) => void
): IntersectionObserver => {
  const amountMap = new Map<Element, number>();

  for (const item of entries) {
    amountMap.set(item.el, item.amount);
  }

  const observer = new IntersectionObserver(
    (ioEntries) => {
      const vpH = window.innerHeight;

      for (const entry of ioEntries) {
        if (!entry.isIntersecting) {
          continue;
        }

        const { target } = entry;

        if (!(target instanceof HTMLElement)) {
          continue;
        }

        const requested = amountMap.get(target) ?? 0.3;
        const effective = computeEffectiveThreshold(
          requested,
          entry.boundingClientRect.height,
          vpH
        );

        if (effective === 0 || entry.intersectionRatio >= effective) {
          observer.unobserve(target);
          onReveal(target);
        }
      }
    },
    {
      rootMargin,
      threshold: REVEAL_THRESHOLDS,
    }
  );

  for (const item of entries) {
    observer.observe(item.el);
  }

  return observer;
};

const setupReveals = (
  root: Document,
  prefersReducedMotion: boolean
): (() => void) => {
  const revealNodes = [...root.querySelectorAll<HTMLElement>('[data-reveal]')];

  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    for (const el of revealNodes) {
      markRevealed(el);
    }

    return () => {
      // Nothing to disconnect.
    };
  }

  const groups = new Map<string, RevealGroupItem[]>();

  for (const el of revealNodes) {
    if (el.dataset['revealed'] === 'true') {
      continue;
    }

    const kind = el.dataset['reveal'];
    const amount =
      parseOptionalNumber(el.dataset['revealAmount']) ??
      defaultRevealAmount(kind);
    const margin = el.dataset['revealMargin'] || defaultRevealMargin(kind);
    const list = groups.get(margin);

    if (list) {
      list.push({ amount, el });
    } else {
      groups.set(margin, [{ amount, el }]);
    }
  }

  const pendingInitialReveals = new Set<HTMLElement>();
  let hasPainted = false;

  const paintRafId = requestAnimationFrame(() => {
    hasPainted = true;

    for (const el of pendingInitialReveals) {
      markRevealed(el);
    }

    pendingInitialReveals.clear();
  });

  const handleReveal = (el: HTMLElement) => {
    if (hasPainted) {
      markRevealed(el);
    } else {
      pendingInitialReveals.add(el);
    }
  };

  const observers: IntersectionObserver[] = [];

  for (const [rootMargin, entries] of groups) {
    observers.push(createRevealObserver(rootMargin, entries, handleReveal));
  }

  return () => {
    cancelAnimationFrame(paintRafId);
    pendingInitialReveals.clear();

    for (const observer of observers) {
      observer.disconnect();
    }
  };
};

const collectParallaxNodes = (
  root: Document,
  defaults: MotionEngineDefaults
): ParallaxNode[] => {
  const defaultSlope = defaults.slope ?? DEFAULT_SLOPE;
  const defaultTablet = defaults.tabletFactor ?? DEFAULT_TABLET_FACTOR;
  const nodes: ParallaxNode[] = [];

  for (const outer of root.querySelectorAll<HTMLElement>('[data-parallax]')) {
    const layer = outer.querySelector<HTMLElement>('[data-parallax-layer]');

    if (!layer) {
      continue;
    }

    const rawAlign = outer.dataset['parallaxAlign'];
    const align: 'top' | 'center' =
      rawAlign === 'top' || rawAlign === 'center' ? rawAlign : defaults.align;

    nodes.push({
      align,
      clipHeight: outer.offsetHeight,
      fromYOverride: parseOptionalNumber(outer.dataset['parallaxFromY']),
      lastBottom: '',
      lastTop: '',
      lastTransform: '',
      layer,
      mobileFactor:
        parseOptionalNumber(outer.dataset['parallaxMobile']) ??
        defaults.mobileFactor,
      outer,
      overflowOverride: parseOptionalNumber(outer.dataset['parallaxOverflow']),
      slope:
        parseOptionalNumber(outer.dataset['parallaxSlope']) ?? defaultSlope,
      tabletFactor:
        parseOptionalNumber(outer.dataset['parallaxTablet']) ?? defaultTablet,
      toYOverride: parseOptionalNumber(outer.dataset['parallaxToY']),
    });
  }

  return nodes;
};

const collectScrollRotateNodes = (root: Document): ScrollRotateNode[] => {
  const nodes: ScrollRotateNode[] = [];

  for (const wrapper of root.querySelectorAll<HTMLElement>(
    '[data-scroll-rotate]'
  )) {
    const target = wrapper.querySelector<HTMLElement>(
      '[data-scroll-rotate-target]'
    );

    if (!target) {
      continue;
    }

    target.style.transformOrigin = '50% 50%';
    nodes.push({
      end: parseOptionalNumber(wrapper.dataset['rotateEnd']) ?? 0.6,
      lastTransform: '',
      start: parseOptionalNumber(wrapper.dataset['rotateStart']) ?? 0.2,
      startRotate: parseOptionalNumber(wrapper.dataset['rotateDeg']) ?? -15,
      startY: parseOptionalNumber(wrapper.dataset['rotateY']) ?? 300,
      target,
      wrapper,
    });
  }

  return nodes;
};

const collectServiceRowNodes = (root: Document): ServiceRowNode[] => {
  const nodes: ServiceRowNode[] = [];

  for (const wrapper of root.querySelectorAll<HTMLElement>(
    '[data-service-row]'
  )) {
    const inner = wrapper.querySelector<HTMLElement>(
      '[data-service-row-inner]'
    );

    if (!inner) {
      continue;
    }

    nodes.push({
      imgWrap: wrapper.querySelector<HTMLElement>('[data-service-row-img]'),
      inner,
      lastImgTransform: '',
      lastRowTransform: '',
      wrapper,
    });
  }

  return nodes;
};

const collectInnerHeroNodes = (root: Document): InnerHeroNode[] => {
  const nodes: InnerHeroNode[] = [];

  for (const header of root.querySelectorAll<HTMLElement>(
    '[data-inner-hero]'
  )) {
    nodes.push({
      bg: header.querySelector<HTMLElement>('[data-inner-hero-bg]'),
      header,
      lastBgOpacity: '',
      lastTransform: '',
    });
  }

  return nodes;
};

const syncParallaxBleed = (
  node: ParallaxNode,
  topPx: number,
  bottomPx: number
) => {
  const topStr = `${topPx}px`;
  const bottomStr = `${bottomPx}px`;

  if (node.lastTop !== topStr) {
    node.lastTop = topStr;
    node.layer.style.top = topStr;
  }

  if (node.lastBottom !== bottomStr) {
    node.lastBottom = bottomStr;
    node.layer.style.bottom = bottomStr;
  }
};

const applyParallaxWrites = (
  nodes: readonly ParallaxNode[],
  rects: readonly DOMRect[],
  viewportWidth: number,
  viewportHeight: number
) => {
  for (const [index, node] of nodes.entries()) {
    const rect = rects[index];

    if (!rect) {
      continue;
    }

    const clipHeight = rect.height > 0 ? rect.height : node.clipHeight;
    const state = computeParallaxState({
      align: node.align,
      clipHeight,
      fromYOverride: node.fromYOverride,
      mobileFactor: node.mobileFactor,
      overflowOverride: node.overflowOverride,
      rectTop: rect.top,
      slope: node.slope,
      tabletFactor: node.tabletFactor,
      toYOverride: node.toYOverride,
      viewportHeight,
      viewportWidth,
    });

    syncParallaxBleed(node, state.topPx, state.bottomPx);

    const transform = `translate3d(0, ${state.y.toFixed(2)}px, 0)`;

    if (node.lastTransform !== transform) {
      node.lastTransform = transform;
      node.layer.style.transform = transform;
    }
  }
};

const applyScrollRotateWrites = (
  nodes: readonly ScrollRotateNode[],
  rects: readonly DOMRect[],
  viewportHeight: number
) => {
  for (const [index, node] of nodes.entries()) {
    const rect = rects[index];

    if (!rect) {
      continue;
    }

    const state = computeScrollRotateState({
      elementHeight: rect.height,
      end: node.end,
      rectTop: rect.top,
      start: node.start,
      startRotate: node.startRotate,
      startY: node.startY,
      viewportHeight,
    });

    const transform = `translate3d(0, ${state.y.toFixed(2)}px, 0) rotate(${state.rotate.toFixed(3)}deg)`;

    if (node.lastTransform !== transform) {
      node.lastTransform = transform;
      node.target.style.transform = transform;
    }
  }
};

const applyServiceRowWrites = (
  nodes: readonly ServiceRowNode[],
  rects: readonly DOMRect[],
  viewportHeight: number
) => {
  for (const [index, node] of nodes.entries()) {
    const rect = rects[index];

    if (!rect) {
      continue;
    }

    const state = computeServiceRowState(rect.top, rect.height, viewportHeight);
    const rowTransform = `translate3d(0, ${state.y.toFixed(2)}px, 0)`;

    if (node.lastRowTransform !== rowTransform) {
      node.lastRowTransform = rowTransform;
      node.inner.style.transform = rowTransform;
    }

    if (node.imgWrap) {
      const imgTransform = `scale(${state.scale.toFixed(4)})`;

      if (node.lastImgTransform !== imgTransform) {
        node.lastImgTransform = imgTransform;
        node.imgWrap.style.transform = imgTransform;
      }
    }
  }
};

const applyInnerHeroWrites = (
  nodes: readonly InnerHeroNode[],
  heights: readonly number[],
  scrollY: number
) => {
  for (const [index, node] of nodes.entries()) {
    const height = heights[index] ?? 0;
    const state = computeInnerHeroState(scrollY, height);
    const transform = `translate3d(0, ${state.translateYPercent.toFixed(3)}%, 0)`;

    if (node.lastTransform !== transform) {
      node.lastTransform = transform;
      node.header.style.transform = transform;
    }

    if (node.bg) {
      const opacity = state.bgOpacity.toFixed(4);

      if (node.lastBgOpacity !== opacity) {
        node.lastBgOpacity = opacity;
        node.bg.style.opacity = opacity;
      }
    }
  }
};

export const mountMotionEngine = (
  defaults: MotionEngineDefaults,
  root: Document = document
): MotionEngineController => {
  const prefersReducedMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  const cleanupReveals = setupReveals(root, prefersReducedMotion);

  if (prefersReducedMotion) {
    return {
      destroy: cleanupReveals,
      markDirty: () => {
        // Reduced motion disables scroll-linked transforms.
      },
      tick: () => {
        // Reduced motion disables scroll-linked transforms.
      },
    };
  }

  const parallaxNodes = collectParallaxNodes(root, defaults);
  const scrollRotateNodes = collectScrollRotateNodes(root);
  const serviceRowNodes = collectServiceRowNodes(root);
  const innerHeroNodes = collectInnerHeroNodes(root);

  const hasScrollNodes =
    parallaxNodes.length > 0 ||
    scrollRotateNodes.length > 0 ||
    serviceRowNodes.length > 0 ||
    innerHeroNodes.length > 0;

  let viewportWidth = window.innerWidth;
  let viewportHeight = window.innerHeight;
  let lastScrollY = Number.NaN;
  let dirty = true;

  const syncLayout = () => {
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;

    for (const node of parallaxNodes) {
      node.clipHeight = node.outer.offsetHeight;
      const state = computeParallaxState({
        align: node.align,
        clipHeight: node.clipHeight,
        fromYOverride: node.fromYOverride,
        mobileFactor: node.mobileFactor,
        overflowOverride: node.overflowOverride,
        rectTop: 0,
        slope: node.slope,
        tabletFactor: node.tabletFactor,
        toYOverride: node.toYOverride,
        viewportHeight,
        viewportWidth,
      });

      syncParallaxBleed(node, state.topPx, state.bottomPx);
    }

    dirty = true;
  };

  const tick = () => {
    if (!hasScrollNodes) {
      return;
    }

    const { scrollY } = window;

    if (!dirty && scrollY === lastScrollY) {
      return;
    }

    dirty = false;
    lastScrollY = scrollY;

    const parallaxRects = parallaxNodes.map((node) =>
      node.outer.getBoundingClientRect()
    );
    const rotateRects = scrollRotateNodes.map((node) =>
      node.wrapper.getBoundingClientRect()
    );
    const serviceRowRects = serviceRowNodes.map((node) =>
      node.wrapper.getBoundingClientRect()
    );
    const heroHeights = innerHeroNodes.map((node) => node.header.offsetHeight);

    applyParallaxWrites(
      parallaxNodes,
      parallaxRects,
      viewportWidth,
      viewportHeight
    );
    applyScrollRotateWrites(scrollRotateNodes, rotateRects, viewportHeight);
    applyServiceRowWrites(serviceRowNodes, serviceRowRects, viewportHeight);
    applyInnerHeroWrites(innerHeroNodes, heroHeights, scrollY);
  };

  syncLayout();
  tick();

  window.addEventListener('resize', syncLayout, { passive: true });

  let resizeObserver: ResizeObserver | null = null;

  if ('ResizeObserver' in window && root.body) {
    resizeObserver = new ResizeObserver(() => {
      syncLayout();
    });
    resizeObserver.observe(root.body);
  }

  return {
    destroy: () => {
      cleanupReveals();
      window.removeEventListener('resize', syncLayout);
      resizeObserver?.disconnect();
      resizeObserver = null;
    },
    markDirty: () => {
      dirty = true;
    },
    tick,
  };
};
