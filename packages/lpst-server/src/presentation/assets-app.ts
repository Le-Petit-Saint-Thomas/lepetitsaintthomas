import { buildLogger } from '@infrastructure/logger/index';
import { buildStorageService } from '@infrastructure/storage/s3';
import { MenuFiles } from '@presentation/http/routes/menu-files';
import express from 'express';
import helmet from 'helmet';

// Rollback keeps the application writer frozen. This process deliberately
// initializes only storage and logging, without the database/session/mail DI.
// Rollback keeps the application writer frozen. This process deliberately
// initializes only storage and logging, without the database/session/mail DI.
export const buildAssetsApp = () => {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    '/menu/files',
    MenuFiles({
      dependencies: { logger: buildLogger(), storageService: buildStorageService() },
      router: express.Router(),
    })
  );
  app.get('/health', (_req, res) => res.json({ mode: 'assets-only', status: 'ok' }));
  app.use((_req, res) => res.set('Retry-After', '600').status(503).end());
  return app;
};
