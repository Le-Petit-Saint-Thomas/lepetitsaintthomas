import vm from 'node:vm';

import { describe, expect, test } from 'vitest';

import {
  MOTION_REVEAL_ATTR,
  MOTION_REVEAL_BOOTSTRAP_SCRIPT,
  MOTION_REVEAL_FAILSAFE_MS,
  MOTION_REVEAL_PENDING,
  MOTION_REVEAL_READY,
  disarmMotionReveal,
  markMotionRevealReady,
  preserveMotionRevealOnSwap,
} from '@/lib/motion-reveal';
import type {
  MotionRevealDocument,
  MotionRevealWindow,
} from '@/lib/motion-reveal';

interface ScheduledTimer {
  readonly callback: () => void;
  readonly delay: number;
  readonly id: number;
}

const createHarness = (prefersReducedMotion = false) => {
  const attrs = new Map<string, string>();
  const timers = new Map<number, ScheduledTimer>();
  let nextTimerId = 1;

  const doc: MotionRevealDocument = {
    documentElement: {
      getAttribute: (name: string) => attrs.get(name) ?? null,
      removeAttribute: (name: string) => {
        attrs.delete(name);
      },
      setAttribute: (name: string, value: string) => {
        attrs.set(name, value);
      },
    },
  };

  const win: MotionRevealWindow & {
    readonly matchMedia: (query: string) => { readonly matches: boolean };
    readonly setTimeout: (callback: () => void, delay: number) => number;
  } = {
    clearTimeout: (id: number | undefined) => {
      if (id !== undefined) {
        timers.delete(id);
      }
    },
    matchMedia: (query: string) => ({
      matches:
        prefersReducedMotion && query === '(prefers-reduced-motion: reduce)',
    }),
    setTimeout: (callback: () => void, delay: number) => {
      const id = nextTimerId;

      nextTimerId += 1;
      timers.set(id, { callback, delay, id });

      return id;
    },
  };

  const runBootstrap = () => {
    vm.runInNewContext(MOTION_REVEAL_BOOTSTRAP_SCRIPT, {
      document: doc,
      window: win,
    });
  };

  const flushTimers = () => {
    const pending = [...timers.values()];

    timers.clear();

    for (const timer of pending) {
      timer.callback();
    }
  };

  return { doc, flushTimers, runBootstrap, timers, win };
};

describe('restaurant motion reveal fail-safe', () => {
  test('removes data-motion-reveal after fail-safe timeout when motion JS never loads', () => {
    const { doc, flushTimers, runBootstrap, timers, win } = createHarness();

    runBootstrap();

    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBe(
      MOTION_REVEAL_PENDING
    );
    expect(timers.size).toBe(1);
    expect([...timers.values()][0]?.delay).toBe(MOTION_REVEAL_FAILSAFE_MS);
    expect(win.__lpstMotionFailsafe).toBeDefined();

    flushTimers();

    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBeNull();
    expect(win.__lpstMotionFailsafe).toBeUndefined();
  });

  test('transitions pending -> ready and clears fail-safe timer when motion runtime mounts in time', () => {
    const { doc, flushTimers, runBootstrap, timers, win } = createHarness();

    runBootstrap();
    const armed = markMotionRevealReady(doc, win);

    expect(armed).toBe(true);
    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBe(
      MOTION_REVEAL_READY
    );
    expect(timers.size).toBe(0);
    expect(win.__lpstMotionFailsafe).toBeUndefined();

    flushTimers();

    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBe(
      MOTION_REVEAL_READY
    );
  });

  test('does not re-hide visible content if motion runtime loads after the fail-safe elapsed', () => {
    const { doc, flushTimers, runBootstrap, win } = createHarness();

    runBootstrap();
    flushTimers();

    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBeNull();

    const armed = markMotionRevealReady(doc, win);

    expect(armed).toBe(false);
    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBeNull();
  });

  test('does not arm data-motion-reveal when prefers-reduced-motion is active', () => {
    const { doc, runBootstrap, timers } = createHarness(true);

    runBootstrap();

    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBeNull();
    expect(timers.size).toBe(0);

    preserveMotionRevealOnSwap(doc, true);
    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBeNull();
  });

  test('preserves ready state across Astro View Transitions and disarms cleanly on mount failure', () => {
    const { doc, runBootstrap, timers, win } = createHarness();

    preserveMotionRevealOnSwap(doc, false);
    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBe(
      MOTION_REVEAL_READY
    );

    // Re-running bootstrap when already ready is a no-op.
    runBootstrap();
    expect(timers.size).toBe(0);
    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBe(
      MOTION_REVEAL_READY
    );

    disarmMotionReveal(doc, win);
    expect(doc.documentElement.getAttribute(MOTION_REVEAL_ATTR)).toBeNull();
  });
});
