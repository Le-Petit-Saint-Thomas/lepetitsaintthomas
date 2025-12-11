import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import passport from 'passport';
import session from 'cookie-session';

import { buildHandleNotFound, buildHandleException } from '@presentation/http/middlewares';
import * as router from '@presentation/http/routes';

import { Dependencies } from '@presentation/container';

export function buildApp(dependencies: Dependencies) {
  const { logger } = dependencies;

  const app = express();

  // Middlewares
  app.use(helmet());
  app.use(express.json());
  app.use(cors());
  app.use(
    session({
      name: 'session',
      keys: [process.env.SESSION_KEY ?? 'default'],
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    }),
  );
  app.use(passport.initialize());
  app.use(passport.session());
  app.use('/health', (_req, res) => {
    logger.info({ message: 'Healthcheck OK' });
    res.status(200).send('OK');
  });

  // Routes
  app.use('/booking', router.Booking({ dependencies, router: express.Router() }));
  app.use(
    '/newsletterSubscription',
    router.NewsletterSubscription({ dependencies, router: express.Router() }),
  );
  app.use('/make', router.Make({ dependencies, router: express.Router() }));
  app.use('/gift-card', router.GiftCard({ dependencies, router: express.Router() }));

  app.use('*', buildHandleNotFound());
  app.use(buildHandleException(dependencies));

  return app;
}
