import { expect, test } from 'vitest';

import { isEmail } from './email';

test.each([
  'jeanne@example.com',
  'jeanne.dupont@example.fr',
  'jeanne+resto@gmail.com',
  'contact@atelier.studio',
  'j@sub.domain.co.uk',
])('accepts %s', (address) => {
  expect(isEmail(address)).toBe(true);
});

test.each([
  '',
  'jeanne',
  'jeanne@',
  'jeanne@example',
  'jeanne dupont@example.com',
  '@example.com',
])('refuses "%s"', (value) => {
  expect(isEmail(value)).toBe(false);
});
