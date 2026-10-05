import {
  CLEF_LIMITS,
  parseScreeningResponse,
  validateScreeningInput,
  validClefKey,
  type ClefScreening,
  type ScreeningInput,
} from '../../../../services/mercurial/invoice-screening/index.mjs';

export type { ClefScreening } from '../../../../services/mercurial/invoice-screening/index.mjs';
export interface ClefConfig { url: string; key: string; }
type ClefEnvironment = Partial<Pick<NodeJS.ProcessEnv, 'MERCURIAL_CLEF_URL' | 'MERCURIAL_CLEF_KEY'>>;
type ClefFailure = 'configuration' | 'limit' | 'invalid_request' | 'network' | 'timeout' | 'invalid_response';

export class ClefScreeningError extends Error {
  constructor(readonly code: ClefFailure) {
    super(`Clef screening failed: ${code}`);
    this.name = 'ClefScreeningError';
  }
}

export function readClefConfig(environment: ClefEnvironment = {
  MERCURIAL_CLEF_URL: process.env.MERCURIAL_CLEF_URL,
  MERCURIAL_CLEF_KEY: process.env.MERCURIAL_CLEF_KEY,
}): ClefConfig | undefined {
  const url = environment.MERCURIAL_CLEF_URL;
  const key = environment.MERCURIAL_CLEF_KEY;
  if (url === undefined && key === undefined) return undefined;
  // The server-owned setting may target only this managed Worker. No user URLs,
  // credentials, alternate ports, preview hosts or redirect paths enter fetch.
  if (typeof url !== 'string' || !/^https:\/\/lpst-mercurial-invoice-screening\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev\/screen$/u.test(url)
    || !validClefKey(key)) throw new ClefScreeningError('configuration');
  return { url, key };
}

export interface ClefDocument {
  pageCount: number;
  pages: readonly { page: number; image: string }[];
  trustedIdentity: { buyerNames: readonly string[]; buyerTaxIds?: readonly string[] };
}
export interface ClefOptions {
  config: ClefConfig;
  fetch?: typeof fetch;
  signal?: AbortSignal;
}

function requestInput(source: ClefDocument): ScreeningInput {
  try {
    return validateScreeningInput({
      version: 1,
      pageCount: source.pageCount,
      pages: source.pages.map((page) => ({ page: page.page, image: page.image })),
      identity: { buyerNames: [...source.trustedIdentity.buyerNames], buyerTaxIds: [...source.trustedIdentity.buyerTaxIds ?? []] },
    });
  } catch (error) {
    const exceedsLimit = error !== null && typeof error === 'object' && 'code' in error && error.code === 'screening_limit';
    throw new ClefScreeningError(exceedsLimit ? 'limit' : 'invalid_request');
  }
}

/** Optional private screening only: no classification admits or changes prices. */
export async function screenInvoiceWithClef(source: ClefDocument, options: ClefOptions): Promise<ClefScreening> {
  const config = readClefConfig({ MERCURIAL_CLEF_URL: options.config.url, MERCURIAL_CLEF_KEY: options.config.key });
  if (!config) throw new ClefScreeningError('configuration');
  if (options.signal?.aborted) throw new ClefScreeningError('timeout');
  const input = requestInput(source);
  const body = JSON.stringify(input);
  if (Buffer.byteLength(body, 'utf8') > CLEF_LIMITS.bodyBytes) throw new ClefScreeningError('limit');
  const controller = new AbortController();
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let responseBody: ReadableStream<Uint8Array> | null | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: () => void = () => {};
  const cancelled = new Promise<never>((_resolve, reject) => {
    cancel = () => {
      controller.abort();
      void reader?.cancel().catch(() => {});
      reject(new ClefScreeningError('timeout'));
    };
    timer = setTimeout(cancel, 15_000);
  });
  options.signal?.addEventListener('abort', cancel, { once: true });
  try {
    return await Promise.race([
      cancelled,
      (async () => {
        const response = await (options.fetch ?? fetch)(config.url, {
          method: 'POST',
          headers: { authorization: `Bearer ${config.key}`, 'content-type': 'application/json', accept: 'application/json' },
          body,
          redirect: 'error',
          cache: 'no-store',
          signal: controller.signal,
        });
        responseBody = response.body;
        if (controller.signal.aborted) throw new ClefScreeningError('timeout');
        if (response.status !== 200 || response.redirected) throw new ClefScreeningError('network');
        if (response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json' || !response.body) throw new ClefScreeningError('invalid_response');
        const declared = response.headers.get('content-length');
        if (declared !== null && (!/^\d+$/u.test(declared) || Number(declared) > CLEF_LIMITS.responseBytes)) throw new ClefScreeningError('invalid_response');
        reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let size = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (controller.signal.aborted) throw new ClefScreeningError('timeout');
          if (done) break;
          size += value.byteLength;
          if (size > CLEF_LIMITS.responseBytes) {
            await reader.cancel();
            throw new ClefScreeningError('invalid_response');
          }
          chunks.push(value);
        }
        try {
          const payload: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
          return parseScreeningResponse(payload, input.pages.map((page) => page.page));
        } catch { throw new ClefScreeningError('invalid_response'); }
      })(),
    ]);
  } catch (error) {
    if (error instanceof ClefScreeningError) throw error;
    throw new ClefScreeningError(controller.signal.aborted ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', cancel);
    controller.abort();
    if (reader) void reader.cancel().catch(() => {});
    else void responseBody?.cancel().catch(() => {});
    reader?.releaseLock();
  }
}
