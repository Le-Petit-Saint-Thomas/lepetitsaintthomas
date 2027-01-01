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
});
