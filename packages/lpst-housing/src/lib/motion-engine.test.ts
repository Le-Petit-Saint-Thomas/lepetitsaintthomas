import { describe, expect, it } from 'bun:test';

import {
  clamp01,
  computeBreakpointFactor,
  computeEffectiveThreshold,
  computeInnerHeroState,
  computeParallaxState,
  computeScrollProgress,
  computeScrollRotateState,
  computeServiceRowState,
  mapRange,
} from 'lpst-ui/lib/motion-engine';

describe('motion-engine pure math', () => {
  it('clamps values cleanly into [0, 1]', () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(0)).toBe(0);
    expect(clamp01(0.42)).toBe(0.42);
    expect(clamp01(1)).toBe(1);
    expect(clamp01(2.5)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
    expect(clamp01(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('maps ranges with clamping and zero-span safety', () => {
    expect(mapRange(0.2, 0.2, 0.6, -15, 0)).toBe(-15);
    expect(mapRange(0.4, 0.2, 0.6, -15, 0)).toBeCloseTo(-7.5, 5);
    expect(mapRange(0.6, 0.2, 0.6, -15, 0)).toBe(0);
    expect(mapRange(0.9, 0.2, 0.6, -15, 0)).toBe(0);
    expect(mapRange(0, 0.2, 0.6, -15, 0)).toBe(-15);
    expect(mapRange(0.5, 0.5, 0.5, 10, 20)).toBe(10);
  });

  it('selects exact Framer breakpoint factors (mobile < 810, tablet 810..1199, desktop >= 1200)', () => {
    expect(computeBreakpointFactor(390, 1.1, 0.27)).toBe(0.27);
    expect(computeBreakpointFactor(809, 1.1, 0.27)).toBe(0.27);
    expect(computeBreakpointFactor(810, 1.1, 0.27)).toBe(1.1);
    expect(computeBreakpointFactor(1199, 1.1, 0.27)).toBe(1.1);
    expect(computeBreakpointFactor(1200, 1.1, 0.27)).toBe(1);
    expect(computeBreakpointFactor(1440, 1.1, 0.27)).toBe(1);
  });

  it('matches Framer Motion offset ["start end", "end start"] scroll progress', () => {
    expect(computeScrollProgress(900, 600, 900)).toBe(0);
    expect(computeScrollProgress(150, 600, 900)).toBeCloseTo(0.5, 5);
    expect(computeScrollProgress(-600, 600, 900)).toBe(1);
    expect(computeScrollProgress(1200, 600, 900)).toBe(0);
    expect(computeScrollProgress(-900, 600, 900)).toBe(1);
    expect(computeScrollProgress(0, 0, 0)).toBe(0);
  });

  it('computes housing ParallaxImage state (align top, mobileFactor 0.27)', () => {
    const start = computeParallaxState({
      align: 'top',
      clipHeight: 600,
      mobileFactor: 0.27,
      rectTop: 900,
      slope: 0.111,
      tabletFactor: 1.1,
      viewportHeight: 900,
      viewportWidth: 1440,
    });
    expect(start.topPx).toBe(-100);
    expect(start.bottomPx).toBe(-100);
    expect(start.progress).toBe(0);
    expect(start.y).toBeCloseTo(-99.9, 5);

    const end = computeParallaxState({
      align: 'top',
      clipHeight: 600,
      mobileFactor: 0.27,
      rectTop: -600,
      slope: 0.111,
      tabletFactor: 1.1,
      viewportHeight: 900,
      viewportWidth: 1440,
    });
    expect(end.topPx).toBe(-100);
    expect(end.bottomPx).toBe(-100);
    expect(end.progress).toBe(1);
    expect(end.y).toBeCloseTo(66.6, 5);

    // When 5% base overflow exceeds max travel, align:'top' preserves extra bottom bleed.
    const subtle = computeParallaxState({
      align: 'top',
      clipHeight: 600,
      mobileFactor: 0.27,
      rectTop: 900,
      slope: 0.028,
      tabletFactor: 1.1,
      viewportHeight: 900,
      viewportWidth: 1440,
    });
    expect(subtle.topPx).toBe(-26);
    expect(subtle.bottomPx).toBe(-30);

    // Zero travel produces clean 0 (never -0) for align:'top'.
    const staticBox = computeParallaxState({
      align: 'top',
      clipHeight: 600,
      mobileFactor: 0.27,
      rectTop: 0,
      slope: 0,
      tabletFactor: 1.1,
      viewportHeight: 900,
      viewportWidth: 1440,
    });
    expect(Object.is(staticBox.topPx, 0)).toBe(true);
    expect(staticBox.bottomPx).toBe(-30);
  });

  it('computes restaurant ParallaxImage state (align center, mobileFactor 0.4, overrides)', () => {
    const mid = computeParallaxState({
      align: 'center',
      clipHeight: 500,
      mobileFactor: 0.4,
      rectTop: 200,
      slope: 0.111,
      tabletFactor: 1.1,
      viewportHeight: 900,
      viewportWidth: 390,
    });
    expect(mid.topPx).toBe(-40);
    expect(mid.bottomPx).toBe(-40);
    expect(mid.progress).toBeCloseTo(0.5, 5);

    const overridden = computeParallaxState({
      align: 'center',
      clipHeight: 500,
      fromYOverride: -40,
      mobileFactor: 0.4,
      overflowOverride: 40,
      rectTop: 900,
      slope: 0.111,
      tabletFactor: 1.1,
      toYOverride: 40,
      viewportHeight: 900,
      viewportWidth: 1440,
    });
    expect(overridden.topPx).toBe(-40);
    expect(overridden.bottomPx).toBe(-40);
    expect(overridden.y).toBe(-40);

    // Larger explicit overflowOverride is still honored when it exceeds travel.
    const wideBleed = computeParallaxState({
      align: 'center',
      clipHeight: 500,
      fromYOverride: -40,
      mobileFactor: 0.4,
      overflowOverride: 120,
      rectTop: 900,
      slope: 0.111,
      tabletFactor: 1.1,
      toYOverride: 40,
      viewportHeight: 900,
      viewportWidth: 1440,
    });
    expect(wideBleed.topPx).toBe(-60);
    expect(wideBleed.bottomPx).toBe(-60);
  });

  it('guarantees zero parallax bleed gap across scroll progress [0, 1] for both align center and align top', () => {
    const scenarios = [
      {
        align: 'center' as const,
        clipHeight: 448,
        mobileFactor: 0.4,
        slope: 0.111,
        tabletFactor: 1.1,
        viewportHeight: 900,
        viewportWidth: 1440,
      },
      {
        align: 'center' as const,
        clipHeight: 448,
        mobileFactor: 0.4,
        slope: 0.111,
        tabletFactor: 1.1,
        viewportHeight: 1024,
        viewportWidth: 900,
      },
      {
        align: 'center' as const,
        clipHeight: 350,
        mobileFactor: 0.4,
        slope: 0.111,
        tabletFactor: 1.1,
        viewportHeight: 844,
        viewportWidth: 390,
      },
      {
        align: 'top' as const,
        clipHeight: 648,
        mobileFactor: 0.27,
        slope: 0.111,
        tabletFactor: 1.1,
        viewportHeight: 900,
        viewportWidth: 1440,
      },
      {
        align: 'top' as const,
        clipHeight: 648,
        mobileFactor: 0.27,
        slope: 0.111,
        tabletFactor: 1.1,
        viewportHeight: 1024,
        viewportWidth: 900,
      },
      {
        align: 'top' as const,
        clipHeight: 420,
        mobileFactor: 0.27,
        slope: 0.111,
        tabletFactor: 1.1,
        viewportHeight: 844,
        viewportWidth: 390,
      },
      {
        align: 'top' as const,
        clipHeight: 1400,
        mobileFactor: 0.27,
        slope: 0.111,
        tabletFactor: 1.1,
        viewportHeight: 900,
        viewportWidth: 1440,
      },
      {
        align: 'center' as const,
        clipHeight: 500,
        fromYOverride: -95,
        mobileFactor: 0.4,
        overflowOverride: 10,
        slope: 0.111,
        tabletFactor: 1.1,
        toYOverride: 120,
        viewportHeight: 900,
        viewportWidth: 1440,
      },
    ];

    const steps = 40;

    for (const scenario of scenarios) {
      const span = scenario.viewportHeight + scenario.clipHeight;
      const startState = computeParallaxState({
        ...scenario,
        rectTop: scenario.viewportHeight,
      });
      const endState = computeParallaxState({
        ...scenario,
        rectTop: -scenario.clipHeight,
      });
      const maxTravel = Math.max(Math.abs(startState.y), Math.abs(endState.y));

      expect(-startState.topPx).toBeGreaterThanOrEqual(maxTravel);
      expect(-startState.bottomPx).toBeGreaterThanOrEqual(maxTravel);

      for (let i = 0; i <= steps; i += 1) {
        const progress = i / steps;
        const rectTop = scenario.viewportHeight - progress * span;
        const state = computeParallaxState({ ...scenario, rectTop });

        const layerTop = state.topPx + state.y;
        const layerBottom = scenario.clipHeight - state.bottomPx + state.y;

        expect(layerTop).toBeLessThanOrEqual(0);
        expect(layerBottom).toBeGreaterThanOrEqual(scenario.clipHeight);
      }
    }
  });

  it('computes ScrollRotateCard [0.2, 0.6] and ReserveSection [0.258, 0.5806] states', () => {
    // At progress 0.2 (rectTop = 900 - 0.2 * 1500 = 600): still at start (-15deg, 300px)
    const startCard = computeScrollRotateState({
      elementHeight: 600,
      end: 0.6,
      rectTop: 600,
      start: 0.2,
      startRotate: -15,
      startY: 300,
      viewportHeight: 900,
    });
    expect(startCard.rotate).toBeCloseTo(-15, 5);
    expect(startCard.y).toBeCloseTo(300, 5);

    // At progress 0.6 (rectTop = 900 - 0.6 * 1500 = 0): settled at 0deg, 0px
    const settledCard = computeScrollRotateState({
      elementHeight: 600,
      end: 0.6,
      rectTop: 0,
      start: 0.2,
      startRotate: -15,
      startY: 300,
      viewportHeight: 900,
    });
    expect(settledCard.rotate).toBeCloseTo(0, 5);
    expect(settledCard.y).toBeCloseTo(0, 5);

    // ReserveSection midpoint (~0.4193)
    const reserveMid = computeScrollRotateState({
      elementHeight: 1000,
      end: 0.5806,
      rectTop: 1000 - 0.4193 * 2000,
      start: 0.258,
      startRotate: -15,
      startY: 300,
      viewportHeight: 1000,
    });
    expect(reserveMid.rotate).toBeCloseTo(-7.5, 1);
    expect(reserveMid.y).toBeCloseTo(150, 1);
  });

  it('computes ServicesSection ServiceRow [0, 0.31] y (-95 -> 0) and scale (1.08 -> 1)', () => {
    const start = computeServiceRowState(900, 500, 900);
    expect(start.y).toBe(-95);
    expect(start.scale).toBe(1.08);

    const end = computeServiceRowState(900 - 0.31 * 1400, 500, 900);
    expect(end.y).toBeCloseTo(0, 5);
    expect(end.scale).toBeCloseTo(1, 5);

    const past = computeServiceRowState(-100, 500, 900);
    expect(past.y).toBe(0);
    expect(past.scale).toBe(1);
  });

  it('computes InnerPageHero header translateY (0 -> 90%) and bg opacity (1 -> 0 over [0, 0.9])', () => {
    const top = computeInnerHeroState(0, 700);
    expect(top.translateYPercent).toBe(0);
    expect(top.bgOpacity).toBe(1);

    const mid = computeInnerHeroState(350, 700);
    expect(mid.translateYPercent).toBeCloseTo(45, 5);
    expect(mid.bgOpacity).toBeCloseTo(1 - 0.5 / 0.9, 5);

    const ninety = computeInnerHeroState(630, 700);
    expect(ninety.translateYPercent).toBeCloseTo(81, 5);
    expect(ninety.bgOpacity).toBeCloseTo(0, 5);

    const bottom = computeInnerHeroState(900, 700);
    expect(bottom.translateYPercent).toBe(90);
    expect(bottom.bgOpacity).toBe(0);

    const zeroHeight = computeInnerHeroState(100, 0);
    expect(zeroHeight.translateYPercent).toBe(0);
    expect(zeroHeight.bgOpacity).toBe(1);
  });

  it('caps reveal threshold for elements taller than the viewport so they never stall', () => {
    expect(computeEffectiveThreshold(0.4, 400, 900)).toBe(0.4);
    expect(computeEffectiveThreshold(0, 2400, 900)).toBe(0);
    expect(computeEffectiveThreshold(0.4, 3000, 900)).toBeCloseTo(0.255, 3);
    expect(computeEffectiveThreshold(0.4, 100_000, 900)).toBe(0.01);
  });
});
