import { readFileSync } from 'node:fs';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { DateField } from './components/date-field';
import {
  DateRangeField,
  resolveDateRangeClick,
} from './components/date-range-field';
import { Input } from './components/input';
import { Label } from './components/label';
import { Textarea } from './components/textarea';
import { useTurnstile } from './components/turnstile';
import { cn } from './lib/utils';

const TurnstileProbe = ({ siteKey }: { readonly siteKey?: string }) => {
  const turnstile = useTurnstile({ siteKey });

  return createElement('div', null, turnstile.widget);
};

const toLinearChannel = (channel: number): number => {
  const srgb = channel / 255;

  return srgb <= 4045 / 100_000
    ? srgb / 12.92
    : ((srgb + 0.055) / 1.055) ** 2.4;
};

const relativeLuminance = (rgb: readonly [number, number, number]): number =>
  0.2126 * toLinearChannel(rgb[0]) +
  0.7152 * toLinearChannel(rgb[1]) +
  0.0722 * toLinearChannel(rgb[2]);

describe('lpst-ui components and helpers', () => {
  test('cn merges conditional and conflicting Tailwind classes', () => {
    expect(cn('px-2 py-1', 'px-4', { hidden: false }, 'text-sm')).toBe(
      'py-1 px-4 text-sm'
    );
  });

  test('resolveDateRangeClick handles draft, forward/backward commit, single-day range, and maxDays limit', () => {
    const day1 = new Date(2026, 4, 10);
    const day5 = new Date(2026, 4, 14);
    const day20 = new Date(2026, 4, 29);

    expect(resolveDateRangeClick(null, day5, 10)).toEqual({
      kind: 'draft',
      start: day5,
    });

    expect(resolveDateRangeClick(day1, day5, 10)).toEqual({
      kind: 'commit',
      range: { from: day1, to: day5 },
    });

    expect(resolveDateRangeClick(day5, day1, 10)).toEqual({
      kind: 'commit',
      range: { from: day1, to: day5 },
    });

    expect(resolveDateRangeClick(day5, day5, 1)).toEqual({
      kind: 'commit',
      range: { from: day5, to: day5 },
    });

    expect(resolveDateRangeClick(day1, day20, 10)).toEqual({
      kind: 'exceeded',
      maxDays: 10,
    });
  });

  test('DateField renders accessible trigger attributes, invalid state, localized strings, and clear button', () => {
    const emptyFrHtml = renderToStaticMarkup(
      createElement(DateField, {
        id: 'booking-date',
        invalid: true,
        locale: 'fr-FR',
        onChange: () => {
          // noop
        },
      })
    );

    expect(emptyFrHtml).toContain('id="booking-date"');
    expect(emptyFrHtml).toContain('aria-expanded="false"');
    expect(emptyFrHtml).toContain('aria-haspopup="dialog"');
    expect(emptyFrHtml).toContain('data-invalid="true"');
    expect(emptyFrHtml).toContain('Choisir une date');
    expect(emptyFrHtml).toContain('aria-hidden="true"');

    const filledEnHtml = renderToStaticMarkup(
      createElement(DateField, {
        clearable: true,
        locale: 'en-GB',
        onChange: () => {
          // noop
        },
        value: new Date(2026, 5, 15),
      })
    );

    expect(filledEnHtml).not.toContain('data-invalid=');
    expect(filledEnHtml).toContain('aria-label="Clear date"');
    expect(filledEnHtml).toContain('2026');
  });

  test('DateRangeField renders accessible dialog trigger markup', () => {
    const html = renderToStaticMarkup(
      createElement(DateRangeField, {
        id: 'stats-range',
        locale: 'fr-FR',
        onChange: () => {
          // noop
        },
        value: {
          from: new Date(2026, 4, 1),
          to: new Date(2026, 4, 15),
        },
      })
    );

    expect(html).toContain('id="stats-range"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).toContain('2026');
  });

  test('Label hides decorative required asterisk from screen readers and Input/Textarea forward aria-invalid', () => {
    const labelHtml = renderToStaticMarkup(
      createElement(Label, { htmlFor: 'email', required: true }, 'Email')
    );

    expect(labelHtml).toContain('for="email"');
    expect(labelHtml).toContain('Email');
    expect(labelHtml).toContain('aria-hidden="true"');

    const inputHtml = renderToStaticMarkup(
      createElement(Input, { 'aria-invalid': true, id: 'email', type: 'email' })
    );
    expect(inputHtml).toContain('data-slot="input"');
    expect(inputHtml).toContain('aria-invalid="true"');

    const textareaHtml = renderToStaticMarkup(
      createElement(Textarea, { 'aria-invalid': true, id: 'comment' })
    );
    expect(textareaHtml).toContain('data-slot="textarea"');
    expect(textareaHtml).toContain('aria-invalid="true"');
  });

  test('useTurnstile omits widget when unconfigured and mounts container when siteKey is provided', () => {
    expect(renderToStaticMarkup(createElement(TurnstileProbe))).toBe(
      '<div></div>'
    );
    expect(
      renderToStaticMarkup(
        createElement(TurnstileProbe, { siteKey: '0xTESTSITEKEY' })
      )
    ).toBe('<div><div></div></div>');
  });

  test('date-field.css renders disabled dates with legible contrast and without double-fading opacity', () => {
    const css = readFileSync(
      new URL('components/date-field.css', import.meta.url),
      'utf-8'
    );
    const opacityMatch = /--rdp-disabled-opacity:\s*(?<opacity>[0-9.]+)/u.exec(
      css
    );
    const disabledRuleMatch =
      /\.lpst-rdp\s+\.rdp-disabled\s+\.rdp-day_button\s*\{(?<block>[^}]+)\}/u.exec(
        css
      );

    expect(opacityMatch?.groups).toBeDefined();
    expect(disabledRuleMatch?.groups).toBeDefined();

    const opacity = Number(opacityMatch?.groups?.opacity);
    const disabledBlock = disabledRuleMatch?.groups?.block ?? '';
    const colorMatch = /color:\s*#(?<hex>[0-9a-f]{6})/iu.exec(disabledBlock);

    expect(opacity).toBe(1);
    expect(colorMatch?.groups?.hex).toBeDefined();

    const hex = colorMatch?.groups?.hex ?? '';
    const parseChannel = (offset: number): number =>
      Number.parseInt(hex.slice(offset, offset + 2), 16);
    const contrastOver = (bg: readonly [number, number, number]): number => {
      const fg: readonly [number, number, number] = [
        parseChannel(0) * opacity + bg[0] * (1 - opacity),
        parseChannel(2) * opacity + bg[1] * (1 - opacity),
        parseChannel(4) * opacity + bg[2] * (1 - opacity),
      ];
      const lBg = relativeLuminance(bg);
      const lFg = relativeLuminance(fg);

      return (Math.max(lBg, lFg) + 0.05) / (Math.min(lBg, lFg) + 0.05);
    };

    // White popover (lpst-restaurant) passes WCAG AA (>= 4.5:1); cream popover (lpst-housing) >= 4.0:1.
    expect(contrastOver([255, 255, 255])).toBeGreaterThanOrEqual(4.5);
    expect(contrastOver([244, 239, 233])).toBeGreaterThanOrEqual(4);
    expect(disabledBlock).toContain('text-decoration: line-through');
    expect(disabledBlock).toContain('cursor: not-allowed');
  });
});
