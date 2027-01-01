import { describe, expect, test } from 'vitest';

import {
  isValidPhone,
  normalizePhone,
  parseValidSeats,
} from './booking-validation';

describe('booking-validation', () => {
  test('normalizes formatted phone numbers and validates against server rules', () => {
    expect(normalizePhone(' 06 12.34-56 (78) ')).toBe('0612345678');
    expect(isValidPhone('06 12 34 56 78')).toBe(true);
    expect(isValidPhone('+33 6 12 34 56 78')).toBe(true);
    expect(isValidPhone('02.51.49.05.99')).toBe(true);

    // Too short, too long (>15 chars), or non-digit characters
    expect(isValidPhone('12345')).toBe(false);
    expect(isValidPhone('+336123456789012')).toBe(false);
    expect(isValidPhone('abc-def-ghij')).toBe(false);
    expect(isValidPhone('06+12345678')).toBe(false);
  });

  test('validates party size as an integer between 1 and 500', () => {
    expect(parseValidSeats('1')).toBe(1);
    expect(parseValidSeats(' 42 ')).toBe(42);
    expect(parseValidSeats('500')).toBe(500);

    expect(parseValidSeats('')).toBeUndefined();
    expect(parseValidSeats('0')).toBeUndefined();
    expect(parseValidSeats('-3')).toBeUndefined();
    expect(parseValidSeats('2.5')).toBeUndefined();
    expect(parseValidSeats('501')).toBeUndefined();
    expect(parseValidSeats('4abc')).toBeUndefined();
  });
});
