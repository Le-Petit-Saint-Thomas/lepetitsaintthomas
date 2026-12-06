import assert from 'node:assert/strict';

// Booking slots are Europe/Paris wall-clock times and the backend validates them
// in that zone, so the ISO instant the form submits must not depend on the
// visitor's device timezone. Vitest starts each worker with the deliberately
// non-Paris TZ=America/New_York; run this suite with bun run test:arrival-date.
import { afterEach, test } from 'vitest';

import { toParisIso } from './arrival-date.ts';

const initialTimezone = process.env.TZ;

afterEach(() => {
  if (initialTimezone === undefined) {
    delete process.env.TZ;
  } else {
    process.env.TZ = initialTimezone;
  }
});

// Device timezones on both sides of Paris, so an offset bug shifts the hour in
// one direction and the civil day in the other.
const DEVICE_ZONES = [
  'America/New_York',
  'Europe/London',
  'Pacific/Kiritimati',
];

// [picked civil day, slot, expected instant]
const CASES = [
  // CEST (UTC+2), Sunday lunch
  ['2026-08-16', '12:15', '2026-08-16T10:15:00.000Z'],
  // CEST, last dinner slot
  ['2026-08-15', '21:00', '2026-08-15T19:00:00.000Z'],
  // CET (UTC+1), winter lunch
  ['2026-01-14', '12:15', '2026-01-14T11:15:00.000Z'],
  // CET→CEST switch day
  ['2026-03-29', '12:15', '2026-03-29T10:15:00.000Z'],
  // CEST→CET switch day
  ['2026-10-25', '12:15', '2026-10-25T11:15:00.000Z'],
];

// react-day-picker hands the form a Date at the device's local midnight for the
// day the user clicked, which is what the helper receives.
const localMidnight = (isoDay) => {
  const [y, m, d] = isoDay.split('-').map(Number);

  return new Date(y, m - 1, d);
};

test('the process timezone is not Europe/Paris', () => {
  assert.notEqual(process.env.TZ, 'Europe/Paris');
});

for (const zone of DEVICE_ZONES) {
  test(`slots resolve to Paris wall-clock time on a ${zone} device`, () => {
    process.env.TZ = zone;

    for (const [isoDay, slot, expected] of CASES) {
      assert.equal(
        toParisIso(localMidnight(isoDay), slot),
        expected,
        `${isoDay} ${slot} in ${zone}`
      );
    }
  });
}
