// Booking slots are Europe/Paris wall-clock times and the API validates them in
// that zone, so the submitted instant has to be built from the picked civil date
// + slot resolved against Paris — never against the visitor's device timezone.
const PARIS_PARTS = new Intl.DateTimeFormat('en-US', {
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
  minute: '2-digit',
  month: '2-digit',
  second: '2-digit',
  timeZone: 'Europe/Paris',
  year: 'numeric',
});

// Paris offset (ms) in effect at `instant`, read back through Intl so CET and
// CEST are both handled without hardcoding either.
const parisOffset = (instant: number): number => {
  const p: Record<string, string> = {};

  for (const { type, value } of PARIS_PARTS.formatToParts(instant)) {
    p[type] = value;
  }

  return (
    Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) -
    instant
  );
};

/** Parse a `YYYY-MM-DD` string into a local Date at midnight (for calendar matching). */
export const fromIsoDay = (isoDay: string): Date => {
  const [y = 0, m = 1, d = 1] = isoDay.split('-').map(Number);

  return new Date(y, m - 1, d);
};

/**
 * ISO instant for the `HH:mm` slot on the day picked in the calendar, read as
 * Paris local time. `date` is only used for its civil year/month/day, so a
 * device west of Paris cannot shift the booking onto the previous day.
 */
export const toParisIso = (date: Date, slot: string): string => {
  const [h = 0, m = 0] = slot.split(':').map(Number);

  const wall = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    h,
    m
  );

  // Two passes: on a DST-transition day the first offset is read at the wrong
  // instant, and the second lands on the correct side of the change.
  return new Date(wall - parisOffset(wall - parisOffset(wall))).toISOString();
};
