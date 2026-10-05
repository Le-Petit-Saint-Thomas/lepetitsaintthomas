import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { scoreCorpus, type BenchmarkDocument } from './evaluation-mercurial';

const root = resolve(import.meta.dirname, '../../../tools/mercurial/mercurial-evaluation');
const read = (name: string) => JSON.parse(readFileSync(resolve(root, name), 'utf8')) as BenchmarkDocument[];

describe('synthetic evaluation fixtures', () => {
  it('separates perfect printed extraction from wrong conversions, unsafe prices and exclusion', () => {
    const report = scoreCorpus(read('synthetic-reference.json'), read('synthetic-observed.json'));
    expect(report.printed).toEqual({ expected: 9, correct: 9, wrong: 0, absent: 0 });
    expect(report.conversions).toEqual({ expected: 3, correct: 1, wrong: 1, absent: 1 });
    expect(report.prices).toEqual({ expected: 3, correct: 0, incorrectAdmitted: 2, abstained: 1 });
    expect(report.classification.excludedAdmitted).toBe(1);
  });
});
