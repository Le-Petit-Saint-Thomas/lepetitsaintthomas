import { describe, expect, test } from 'vitest';

import { evaluateBudget, readFlagValue } from './check-budget.ts';

describe('evaluateBudget', () => {
  test('parses both space-separated and equals-separated CLI flags', () => {
    expect(
      readFlagValue(['--name', 'checks', '--max-seconds', '5'], '--name')
    ).toBe('checks');
    expect(
      readFlagValue(['--name=checks', '--max-seconds=5'], '--max-seconds')
    ).toBe('5');
    expect(readFlagValue(['--other', '1'], '--max-seconds')).toBeUndefined();
  });
  test('passes when command exits 0 within budget', () => {
    const result = evaluateBudget('typecheck', 2.4, 5, 0);

    expect(result.exceeded).toBe(false);
    expect(result.exitCode).toBe(0);
  });

  test('flags exceeded when elapsed time crosses the budget', () => {
    const result = evaluateBudget('fmt', 1.25, 1, 0);

    expect(result.exceeded).toBe(true);
    expect(result.exitCode).toBe(0);
  });

  test('preserves non-zero exit codes even when under budget', () => {
    const result = evaluateBudget('lint', 0.4, 5, 1);

    expect(result.exceeded).toBe(false);
    expect(result.exitCode).toBe(1);
  });
});
