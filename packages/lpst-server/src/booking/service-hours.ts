// The restaurant's services, in Europe/Paris wall-clock time, mirroring the
// published opening hours (the site's messages and structured data, and the
// reservation form's slots): closed Monday and Tuesday, lunch and dinner
// Wednesday to Saturday, lunch only on Sunday. Bounds are inclusive. A change
// of hours edits this table, the form and the advertised copy together.
interface ServiceWindow {
  readonly from: string;
  readonly to: string;
}

const LUNCH: ServiceWindow = { from: '12:15', to: '13:45' };
const DINNER: ServiceWindow = { from: '19:30', to: '21:00' };

const SERVICES = new Map<string, readonly ServiceWindow[]>([
  ['Fri', [LUNCH, DINNER]],
  ['Sat', [LUNCH, DINNER]],
  ['Sun', [LUNCH]],
  ['Thu', [LUNCH, DINNER]],
  ['Wed', [LUNCH, DINNER]],
]);

const paris = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  hourCycle: 'h23',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
  weekday: 'short',
});

/** Whether the instant falls within a service, judged on Paris's clock. */
export const isWithinServiceHours = (instant: Date): boolean => {
  if (Number.isNaN(instant.getTime())) {
    return false;
  }

  const parts = Object.fromEntries(
    paris.formatToParts(instant).map((part) => [part.type, part.value])
  );

  // Zero-padded HH:mm compares as text.
  const time = `${parts['hour']}:${parts['minute']}`;

  return (SERVICES.get(parts['weekday'] ?? '') ?? []).some(
    ({ from, to }) => time >= from && time <= to
  );
};

/** The arrival written out for an email: "samedi 6 décembre 2026 à 12:15". */
export const formatArrival = (instant: Date): string =>
  instant.toLocaleString('fr-FR', {
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    month: 'long',
    timeZone: 'Europe/Paris',
    weekday: 'long',
    year: 'numeric',
  });
