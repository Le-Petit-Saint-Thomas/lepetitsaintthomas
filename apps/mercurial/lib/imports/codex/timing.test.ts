import { afterEach, expect, it, vi } from 'vitest';
vi.mock('../../auth-api', () => ({ requireApiSession: vi.fn() }));
import { importTiming } from '../index';
import { importProcessingMode } from '../route-budget';
afterEach(() => vi.unstubAllEnvs());
it('Codex default admits a complete extraction and its lease outlasts the worker', () => {
  const timing = importTiming();
  expect(timing).toEqual({ minimumWorkerBudgetMs: 1981000, leaseMs: 2040000, defaultWorkerBudgetMs: 2005000 });
});
it('http_codex_import_is_deferred even if auto requested', () => {
  vi.stubEnv('INVOICE_AI_PROVIDER', 'codex-subscription');
  expect(importProcessingMode(new Request('https://mercurial.test/?processing=auto'))).toBe('deferred');
});
