import { afterEach, expect, it, vi } from 'vitest';
vi.mock('../../auth-api', () => ({ requireApiSession: vi.fn() }));
import { importTiming } from '../index';
import { resolveModelProfile } from '../../extraction/model-profile';
import { importProcessingMode } from '../route-budget';
afterEach(() => vi.unstubAllEnvs());
it('Codex default admits a complete extraction and its lease outlasts the worker', () => {
  const timing = importTiming(resolveModelProfile(undefined, 'codex-subscription'));
  expect(timing).toEqual({ minimumWorkerBudgetMs: 901000, leaseMs: 960000, defaultWorkerBudgetMs: 925000 });
  expect(importTiming(resolveModelProfile(undefined, 'openai'))).toEqual({ minimumWorkerBudgetMs: 241000, leaseMs: 280000, defaultWorkerBudgetMs: 245000 });
});
it('http_codex_import_is_deferred even if auto requested', () => {
  vi.stubEnv('INVOICE_AI_PROVIDER', 'codex-subscription');
  expect(importProcessingMode(new Request('https://mercurial.test/?processing=auto'))).toBe('deferred');
});
