import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import passport from 'passport';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import { Pool } from 'pg';

import { buildHandleNotFound, buildHandleException } from '@presentation/http/middlewares';
import * as router from '@presentation/http/routes';
import { configurePassport } from '@infrastructure/auth';

import { Dependencies } from '@presentation/container';
import { MenuFiles } from '@presentation/http/routes/menuFiles';
import {
  buildPublicEmailLimit,
  PublicEmailLimitOptions,
} from '@presentation/http/middlewares/publicEmailLimit';

export function buildApp(
  dependencies: Dependencies,
  options: { publicEmailLimit?: PublicEmailLimitOptions } = {},
) {
  const { logger, userRepository } = dependencies;

  const app = express();

  // Trust proxy in production (needed for secure cookies behind caddy)
  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }

  // Configure Passport with Google OAuth
  configurePassport({ userRepository, logger });

  // Middlewares
  app.use(helmet());
  // Public PDF reads have their own CORS policy and never load user sessions.
  app.use('/menu/files', MenuFiles({ dependencies, router: express.Router() }));
  // Server-to-server fulfillment authenticates inside its handler before its
  // own JSON parser, including every path spelling accepted by the router.
  app.use('/gift-card', router.GiftCard({ dependencies, router: express.Router() }));
  app.use(express.json());

  // CORS configuration
  const allowedOrigins = [
    'http://localhost:3000',
    'https://localhost:3000',
    // Admin backoffice dev server (apps/website-admin, `next dev --port 3001`)
    'http://localhost:3001',
    'https://lepetitsaintthomas.com',
    'https://www.lepetitsaintthomas.com',
    // Admin backoffice (apps/website-admin)
    'https://admin.lepetitsaintthomas.com',
    'https://restaurant-petit-st-thomas.com',
    'https://www.restaurant-petit-st-thomas.com',
    'https://leclosdupetitsaintthomas.com',
    'https://www.leclosdupetitsaintthomas.com',
  ];

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  // Session configuration with PostgreSQL store
  const isProduction = process.env.NODE_ENV === 'production';
  const PgStore = connectPgSimple(session);

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  app.use(
    session({
      store: new PgStore({
        pool,
        tableName: 'session', // Will be created automatically
        createTableIfMissing: true,
      }),
      secret: process.env.SESSION_KEY ?? 'default-dev-key-change-in-production',
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        secure: isProduction,
        httpOnly: true,
        sameSite: 'lax',
      },
    }),
  );

  app.use(passport.initialize());
  app.use(passport.session());

  app.use('/health', (_req, res) => {
    res.status(200).send('OK');
  });

  // One atomic admission budget shared by the public submission routes.
  const publicEmailLimit = buildPublicEmailLimit(options.publicEmailLimit);

  // Routes
  app.use('/auth', router.Auth({ dependencies, router: express.Router() }));
  app.use('/booking', router.Booking({ dependencies, router: express.Router(), publicEmailLimit }));
  app.use(
    '/newsletterSubscription',
    router.NewsletterSubscription({ dependencies, router: express.Router(), publicEmailLimit }),
  );
  app.use('/contact', router.Contact({ dependencies, router: express.Router(), publicEmailLimit }));
  app.use('/make', router.Make({ dependencies, router: express.Router() }));
  app.use('/menu', router.Menu({ dependencies, router: express.Router() }));
  app.use('/announcement', router.Announcement({ dependencies, router: express.Router() }));
  app.use('/blocked-dates', router.BlockedDates({ dependencies, router: express.Router() }));

  app.use('*', buildHandleNotFound());
  app.use(buildHandleException(dependencies));

  return app;
}
