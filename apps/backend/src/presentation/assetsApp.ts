import express from 'express';
import helmet from 'helmet';
import { buildLogger } from '@infrastructure/logger';
import { buildStorageService } from '@infrastructure/storage/s3';
import { MenuFiles } from '@presentation/http/routes/menuFiles';

// Rollback keeps the application writer frozen. This process deliberately
// initializes only storage and logging, without the database/session/mail DI.
export function buildAssetsApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    '/menu/files',
    MenuFiles({
      dependencies: { storageService: buildStorageService(), logger: buildLogger() },
      router: express.Router(),
    }),
  );
  app.get('/health', (_req, res) => res.json({ status: 'ok', mode: 'assets-only' }));
  app.use((_req, res) => res.set('Retry-After', '600').status(503).end());
  return app;
}
