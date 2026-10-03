import { ErrorRequestHandler, IRouter } from 'express';
import cors from 'cors';
import { pipeline } from 'stream';
import { Dependencies } from '@presentation/container';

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
  // eslint-disable-next-line no-control-regex
  !/[\u0000-\u001f\u007f\\]/.test(key) &&
  key.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');

const isRange = (range: string): boolean => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return false;
  if ([match[1], match[2]].some((value) => value && !Number.isSafeInteger(Number(value))))
    return false;
  return !match[1] || !match[2] || Number(match[1]) <= Number(match[2]);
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
      origin: origins,
      methods: ['GET', 'HEAD'],
      allowedHeaders: ['Range', 'If-Range', 'If-None-Match', 'If-Modified-Since'],
      exposedHeaders: ['Accept-Ranges', 'Content-Range', 'Content-Length', 'ETag', 'Last-Modified'],
      maxAge: 3600,
    }),
  );

  router.get<{ 0: string }>('/*', async (req, res) => {
    // Express decodes the wildcard once. Literal percent sequences in object
    // keys must not be decoded again, nor interpreted as filesystem paths.
    const key = req.params[0];
    if (!isMenuKey(key)) return res.status(404).end();
    const head = req.method === 'HEAD';
    // If-Range needs a verified validator. Safely return the whole current PDF
    // rather than combine a new range with the client's older representation.
    const range = head || req.get('If-Range') ? undefined : req.get('Range');
    if (range && !isRange(range)) return res.status(416).end();
    const controller = new AbortController();
    res.once('close', () => {
      if (!res.writableEnded) controller.abort();
    });
    try {
      const file = await storageService.getFile(key, { head, range, signal: controller.signal });
      if (res.destroyed) {
        file.body?.destroy();
        return;
      }
      res.status(file.contentRange ? 206 : 200);
      res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=60',
      });
      if (file.contentLength !== undefined) res.set('Content-Length', String(file.contentLength));
      if (file.contentRange) res.set('Content-Range', file.contentRange);
      if (file.etag) res.set('ETag', file.etag);
      if (file.lastModified) res.set('Last-Modified', file.lastModified.toUTCString());
      if (req.fresh) {
        file.body?.destroy();
        return res.status(304).end();
      }
      if (head) return res.end();
      pipeline(file.body!, res, (error) => {
        if (error && !req.destroyed) logger.warn({ message: 'Menu PDF stream interrupted' });
      });
    } catch (error) {
      if (res.destroyed) return;
      const upstream = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
        ?.httpStatusCode;
      const status = upstream === 404 || upstream === 416 ? upstream : 502;
      if (status === 502) logger.warn({ message: 'Menu PDF storage read failed' });
      res.status(status).end();
    }
  });
  router.all('*', (_req, res) => res.set('Allow', 'GET, HEAD, OPTIONS').status(405).end());
  // Express's wildcard decoder can fail before the request reaches our key
  // validation. Keep those malformed public paths out of the API error flow.
  const handleMalformedKey: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof URIError) {
      res.status(404).end();
      return;
    }
    next(error);
  };
  router.use(handleMalformedKey);
  return router;
};
