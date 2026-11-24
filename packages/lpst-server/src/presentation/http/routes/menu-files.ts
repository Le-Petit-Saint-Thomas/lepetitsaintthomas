import { pipeline } from 'node:stream/promises';

import type { StoredFile } from '@application/interfaces/i-storage-service';
import type { Dependencies } from '@presentation/container';
import cors from 'cors';
import type { ErrorRequestHandler, IRouter, Response } from 'express';
import { z } from 'zod';

import { handleAsyncRoute } from '../handle-async-route';

const origins = [
  'https://lepetitsaintthomas.com',
  'https://www.lepetitsaintthomas.com',
  'https://admin.lepetitsaintthomas.com',
  'https://www.admin.lepetitsaintthomas.com',
  'https://leclosdupetitsaintthomas.com',
  'https://www.leclosdupetitsaintthomas.com',
];

const isMenuKey = (key: string): boolean =>
  key.startsWith('menus/') &&
  key.endsWith('.pdf') &&
  Buffer.byteLength(key) <= 1024 &&
  // Storage keys must deliberately reject control characters.
  // oxlint-disable-next-line no-control-regex
  !/[\u0000-\u001F\u007F\\]/u.test(key) &&
  key.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');

const isRange = (range: string): boolean => {
  const match = /^bytes=(?<from>\d*)-(?<to>\d*)$/u.exec(range);
  if (!match || (!match[1] && !match[2])) {
    return false;
  }
  if ([match[1], match[2]].some((value) => value && !Number.isSafeInteger(Number(value)))) {
    return false;
  }
  return !match[1] || !match[2] || Number(match[1]) <= Number(match[2]);
};

const storageErrorSchema = z.object({
  $metadata: z.object({ httpStatusCode: z.number().optional() }).optional(),
});

const storageErrorStatus = (parsed: ReturnType<typeof storageErrorSchema.safeParse>): number => {
  const upstream = parsed.success ? parsed.data.$metadata?.httpStatusCode : undefined;
  return upstream === 404 || upstream === 416 ? upstream : 502;
};

const setFileHeaders = (res: Response, file: StoredFile): void => {
  res.set({
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=60',
    'Content-Disposition': 'inline',
    'Content-Type': 'application/pdf',
  });
  if (file.contentLength !== undefined) {
    res.set('Content-Length', String(file.contentLength));
  }
  if (file.contentRange) {
    res.set('Content-Range', file.contentRange);
  }
  if (file.etag) {
    res.set('ETag', file.etag);
  }
  if (file.lastModified) {
    res.set('Last-Modified', file.lastModified.toUTCString());
  }
};

// Express's wildcard decoder can fail before the request reaches our key
// validation. Keep those malformed public paths out of the API error flow.
const handleMalformedKey: ErrorRequestHandler = (error, _req, res, next) => {
  if (error instanceof URIError) {
    res.status(404).end();
    return;
  }
  next(error);
};
export const MenuFiles = ({
  dependencies,
  router,
}: {
  dependencies: Pick<Dependencies, 'storageService' | 'logger'>;
  router: IRouter;
}) => {
  const { storageService, logger } = dependencies;
  router.use(
    cors({
      allowedHeaders: ['Range', 'If-Range', 'If-None-Match', 'If-Modified-Since'],
      exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length', 'ETag', 'Last-Modified'],
      maxAge: 3600,
      methods: ['GET', 'HEAD'],
      origin: origins,
    })
  );

  router.get<{ 0: string }>(
    '/*',
    handleAsyncRoute(async (req, res) => {
      // Express decodes the wildcard once. Literal percent sequences in object
      // keys must not be decoded again, nor interpreted as filesystem paths.
      const { 0: key } = req.params;
      if (!isMenuKey(key)) {
        return res.status(404).end();
      }
      const head = req.method === 'HEAD';
      // If-Range needs a verified validator. Safely return the whole current PDF
      // rather than combine a new range with the client's older representation.
      const range = head || req.get('If-Range') ? undefined : req.get('Range');
      if (range && !isRange(range)) {
        return res.status(416).end();
      }
      const controller = new AbortController();
      res.once('close', () => {
        if (!res.writableEnded) {
          controller.abort();
        }
      });
      try {
        const file = await storageService.getFile(key, { head, range, signal: controller.signal });
        if (res.destroyed) {
          file.body?.destroy();
          return;
        }
        res.status(file.contentRange ? 206 : 200);
        setFileHeaders(res, file);
        if (req.fresh) {
          file.body?.destroy();
          return res.status(304).end();
        }
        if (head) {
          return res.end();
        }
        if (!file.body) {
          throw new Error('Storage did not return a readable file');
        }
        try {
          await pipeline(file.body, res);
        } catch {
          if (!req.destroyed) {
            logger.warn({ message: 'Menu PDF stream interrupted' });
          }
        }
      } catch (error) {
        if (res.destroyed) {
          return;
        }
        const status = storageErrorStatus(storageErrorSchema.safeParse(error));
        if (status === 502) {
          logger.warn({ message: 'Menu PDF storage read failed' });
        }
        res.status(status).end();
      }
    })
  );
  router.all('*', (_req, res) => res.set('Allow', 'GET, HEAD, OPTIONS').status(405).end());
  router.use(handleMalformedKey);
  return router;
};
