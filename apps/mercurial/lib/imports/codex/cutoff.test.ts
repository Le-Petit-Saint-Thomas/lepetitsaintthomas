import { expect, it } from 'vitest';
import { latestCodexCollectionCutoff } from './cutoff';
it.each([
  ['2026-10-12T02:59:59.999Z','2026-10-11T03:00:00.000Z'],
  ['2026-10-12T03:00:00.000Z','2026-10-12T03:00:00.000Z'],
  ['2026-10-12T09:45:21.555Z','2026-10-12T03:00:00.000Z'],
  ['2027-01-01T01:00:00.000Z','2026-12-31T03:00:00.000Z'],
])('uses the latest completed 03:00 UTC boundary at %s',(now,expected)=>{
  expect(latestCodexCollectionCutoff(new Date(now)).toISOString()).toBe(expected);
});
