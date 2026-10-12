/** A delayed or manually resumed daily job retains the calendar's UTC boundary. */
export function latestCodexCollectionCutoff(now = new Date()): Date {
  const cutoff = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate(),3));
  if (cutoff > now) cutoff.setUTCDate(cutoff.getUTCDate()-1);
  return cutoff;
}
