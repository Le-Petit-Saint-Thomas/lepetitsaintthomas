import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import passport from 'passport';
import session from 'express-session';
import path from 'path';

import { buildHandleNotFound, buildHandleException } from './http/middlewares';
import * as router from './http/routes';
import { Dependencies } from './container';

export function buildApp(dependencies: Dependencies) {
  const { logger } = dependencies;

  const app = express();

  // Middlewares
  app.use(helmet());
  app.use(express.json());
  app.use(cors());
  app.use(
    session({
      secret: 'keyboard cat',
      resave: false,
      saveUninitialized: true,
      cookie: { secure: true },
    }),
  );
  app.use(express.static(path.join(__dirname, '/public')));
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

  app.use('*', buildHandleNotFound());
  app.use(buildHandleException(dependencies));

  return app;
}
