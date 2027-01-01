// Shared booking form validation & normalization helpers matching
// `src/server/booking.ts` (`BookingRequestSchema`).

const PHONE_PATTERN = /^\+?\d{6,15}$/u;
const MIN_SEATS = 1;
const MAX_SEATS = 500;

/** Strips common display separators (spaces, dots, dashes, parentheses). */
export const normalizePhone = (value: string): string =>
  value.trim().replaceAll(/[\s.()-]/gu, '');

/** Matches the Worker's `BookingRequestSchema` phone constraint (`^+?\d{6,15}$`, <= 15 chars). */
export const isValidPhone = (value: string): boolean => {
  const normalized = normalizePhone(value);

  return normalized.length <= 15 && PHONE_PATTERN.test(normalized);
};

/** Parses and validates a party size string against the server's `1..500` integer rule. */
export const parseValidSeats = (value: string): number | undefined => {
  const trimmed = value.trim();

  if (!/^\d+$/u.test(trimmed)) {
    return undefined;
  }

  const parsed = Number(trimmed);

  if (!Number.isInteger(parsed) || parsed < MIN_SEATS || parsed > MAX_SEATS) {
    return undefined;
  }

  return parsed;
};
