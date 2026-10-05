import { afterEach, describe, expect, it, vi } from 'vitest';

import worker, { normalizeClefResponse, parseScreeningResponse, type ScreeningEnvironment } from '../../../../services/mercurial/invoice-screening/index.mjs';
import { ClefScreeningError, readClefConfig, screenInvoiceWithClef } from './clef';

const key = 'synthetic_clef_key_with_32_characters';
const url = 'https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen';
const jpeg = 'data:image/jpeg;base64,/9j/wAALCAABAAEBAREA/9oACAEBAAA/AP/Z';
const input = () => ({
  pageCount: 2,
  pages: [{ page: 1, image: jpeg }, { page: 2, image: jpeg }],
  trustedIdentity: { buyerNames: ['Synthetic Restaurant', 'Synthetic SARL'], buyerTaxIds: ['SYNTHETIC_TAX_ID'] },
});
const choices = (choice: string, probabilities: Record<string, number>) => ({ type: 'choice', choice, confidence: 0.8, probabilities });
const providerResponse = () => ({
  model: 'clef',
  answers: {
    document_type: choices('invoice', { invoice: 0.8, credit_note: 0.04, quotation: 0.04, delivery_note: 0.04, other: 0.04, uncertain: 0.04 }),
    restaurant_role: choices('buyer', { buyer: 0.8, seller: 0.05, other_buyer: 0.05, mention_only: 0.05, uncertain: 0.05 }),
    readability: choices('readable', { readable: 0.85, partially_readable: 0.05, unreadable: 0.05, uncertain: 0.05 }),
  }, usage: { input_tokens: 120, output_tokens: 0 },
});

afterEach(() => vi.useRealTimers());

describe('optional server Clef configuration', () => {
  it('preserves the financial-only path when both settings are absent', () => {
    expect(readClefConfig({})).toBeUndefined();
  });
  it('accepts the private production workers.dev endpoint and shared key', () => {
    expect(readClefConfig({ MERCURIAL_CLEF_URL: url, MERCURIAL_CLEF_KEY: key })).toEqual({ url, key });
  });
  it.each([
    { MERCURIAL_CLEF_URL: url }, { MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: '', MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: 'http://lpst-mercurial-invoice-screening.synthetic-account.workers.dev/screen', MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: 'https://lpst-mercurial-invoice-screening.synthetic-account.workers.dev:8443/screen', MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: 'https://private.example/screen', MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: `${url}?source=private`, MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: `${url}#private`, MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: url.replace('https://', 'https://PRIVATE_CREDENTIAL@'), MERCURIAL_CLEF_KEY: key },
    { MERCURIAL_CLEF_URL: url, MERCURIAL_CLEF_KEY: 'PRIVATE_KEY_SENTINEL' },
  ])('rejects invalid or partial settings without echoing values %#', (environment) => {
    expect(() => readClefConfig(environment)).toThrow(ClefScreeningError);
    try { readClefConfig(environment); } catch (error) {
      expect(String(error)).not.toMatch(/PRIVATE|private|synthetic-account/);
    }
  });
});

describe('server to Cloudflare screening boundary', () => {
  it('round-trips the real Worker protocol with all pages and configured identity', async () => {
    const calls: Request[] = [];
    const env: ScreeningEnvironment = { MERCURIAL_CLEF_KEY: key, AI: { run: async () => providerResponse() } };
    const fetcher: typeof fetch = async (request, init) => {
      const wire = new Request(request, init);
      calls.push(wire.clone());
      expect(init?.redirect).toBe('error');
      expect(init?.cache).toBe('no-store');
      return await worker.fetch(wire, env);
    };
    const result = await screenInvoiceWithClef(input(), { config: { url, key }, fetch: fetcher });
    expect(result.pages).toEqual([1, 2]);
    expect(result.documentType.choice).toBe('invoice');
    expect(result.buyerRole.choice).toBe('buyer');
    expect(result.usage).toEqual({ inputTokens: 120, outputTokens: 0 });
    expect(calls).toHaveLength(1);
    const sent = await calls[0]!.json();
    expect(sent.identity).toEqual({ buyerNames: ['Synthetic Restaurant', 'Synthetic SARL'], buyerTaxIds: ['SYNTHETIC_TAX_ID'] });
    expect(sent.pages).toHaveLength(2);
    expect(sent.pageCount).toBe(2);
    expect(calls[0]!.headers.get('authorization')).toBe(`Bearer ${key}`);
  });

  it('never sends a document prefix or a remote image', async () => {
    const fetcher = vi.fn();
    for (const source of [{ ...input(), pageCount: 3 }, { ...input(), pageCount: 5 }, { ...input(), pages: [{ page: 1, image: 'https://private.example/source' }, { page: 2, image: jpeg }] }]) {
      await expect(screenInvoiceWithClef(source, { config: { url, key }, fetch: fetcher })).rejects.toBeInstanceOf(ClefScreeningError);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('rejects redirect responses and does not retry or consume their source body', async () => {
    let calls = 0;
    const fetcher: typeof fetch = async () => { calls++; return new Response('PRIVATE_SOURCE_SENTINEL', { status: 302, headers: { location: 'https://private.example' } }); };
    await expect(screenInvoiceWithClef(input(), { config: { url, key }, fetch: fetcher })).rejects.toMatchObject({ code: 'network' });
    expect(calls).toBe(1);
  });

  it('cancels a stalled request after fifteen seconds even when the transport ignores abort', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | null | undefined;
    const work = screenInvoiceWithClef(input(), { config: { url, key }, fetch: async (_request, init) => { signal = init?.signal; return await new Promise(() => {}); } });
    const result = expect(work).rejects.toMatchObject({ code: 'timeout' });
    await vi.advanceTimersByTimeAsync(15_000);
    await result;
    expect(signal?.aborted).toBe(true);
  });

  it('honours cancellation before making a request', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi.fn();
    await expect(screenInvoiceWithClef(input(), { config: { url, key }, signal: controller.signal, fetch: fetcher })).rejects.toMatchObject({ code: 'timeout' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('bounds the response stream and returns safe errors without provider payloads', async () => {
    const fetcher: typeof fetch = async () => new Response('PRIVATE_SOURCE_SENTINEL'.repeat(4000), { headers: { 'content-type': 'application/json' } });
    await expect(screenInvoiceWithClef(input(), { config: { url, key }, fetch: fetcher })).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('binds returned decisions to the complete input page membership', async () => {
    const env: ScreeningEnvironment = { MERCURIAL_CLEF_KEY: key, AI: { run: async () => providerResponse() } };
    const real = await worker.fetch(new Request(url, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ version: 1, pageCount: 2, pages: input().pages, identity: input().trustedIdentity }) }), env);
    const response = await real.json();
    response.pages = [1];
    await expect(screenInvoiceWithClef(input(), { config: { url, key }, fetch: async () => Response.json(response) })).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('rejects malformed UTF-8 without repairing provider bytes', async () => {
    const raw = JSON.stringify(normalizeClefResponse(providerResponse(), [1, 2]));
    const bytes = Buffer.concat([Buffer.from(`${raw.slice(0, -1)},"private":"`), Buffer.from([0xc0]), Buffer.from('"}')]);
    await expect(screenInvoiceWithClef(input(), { config: { url, key }, fetch: async () => new Response(bytes, { headers: { 'content-type': 'application/json' } }) })).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('requires a valid complete page sequence when reloading a screening result', () => {
    const raw = normalizeClefResponse(providerResponse(), [2, 3]);
    expect(() => parseScreeningResponse(raw, [2, 3])).toThrow();
  });

  it('cancels a stalled response stream at the same request deadline', async () => {
    vi.useFakeTimers();
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({ cancel() { cancelled = true; } });
    const work = screenInvoiceWithClef(input(), { config: { url, key }, fetch: async () => new Response(stream, { headers: { 'content-type': 'application/json' } }) });
    const failure = work.catch((error: unknown) => error);
    await vi.waitFor(() => expect(stream.locked).toBe(true));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await failure).toMatchObject({ code: 'timeout' });
    expect(cancelled).toBe(true);
  });
});
