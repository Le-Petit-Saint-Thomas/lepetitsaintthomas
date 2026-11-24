import { configurePassport } from '@infrastructure/auth/passport';
import type { Dependencies } from '@presentation/container';
import { buildHandleNotFound, buildHandleException } from '@presentation/http/middlewares/errors';
import type { PublicEmailLimitOptions } from '@presentation/http/middlewares/public-email-limit';
import { buildPublicEmailLimit } from '@presentation/http/middlewares/public-email-limit';
import { Announcement } from '@presentation/http/routes/announcement';
import { Auth } from '@presentation/http/routes/auth';
import { BlockedDates } from '@presentation/http/routes/blocked-dates';
import { Booking } from '@presentation/http/routes/booking';
import { Contact } from '@presentation/http/routes/contact';
import { GiftCard } from '@presentation/http/routes/gift-card';
import { Make } from '@presentation/http/routes/make';
import { Menu } from '@presentation/http/routes/menu';
import { MenuFiles } from '@presentation/http/routes/menu-files';
import { NewsletterSubscription } from '@presentation/http/routes/newsletter-subscription';
import connectPgSimple from 'connect-pg-simple';
import cors from 'cors';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import passport from 'passport';
import { Pool } from 'pg';

export const buildApp = (
  dependencies: Dependencies,
  options: {
    publicEmailLimit?: PublicEmailLimitOptions;
    sessionStore?: session.Store;
  } = {}
) => {
  const { logger, userRepository } = dependencies;
  const app = express();
  // Trust proxy in production (needed for secure cookies behind caddy)
  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
  }
  // Configure Passport with Google OAuth
  configurePassport({ logger, userRepository });
  // Middlewares
  app.use(helmet());
  // Public PDF reads have their own CORS policy and never load user sessions.
  app.use('/menu/files', MenuFiles({ dependencies, router: express.Router() }));
  // Server-to-server fulfillment authenticates inside its handler before its
  // own JSON parser, including every path spelling accepted by the router.
  app.use('/gift-card', GiftCard({ dependencies, router: express.Router() }));
  app.use(express.json());
  // CORS configuration
  const allowedOrigins = new Set([
    'http://localhost:3000',
    'https://localhost:3000',
    // Admin backoffice dev server (packages/lpst-admin, `next dev --port 3001`)
    'http://localhost:3001',
    'https://lepetitsaintthomas.com',
    'https://www.lepetitsaintthomas.com',
    // Admin backoffice (packages/lpst-admin)
    'https://admin.lepetitsaintthomas.com',
    'https://restaurant-petit-st-thomas.com',
    'https://www.restaurant-petit-st-thomas.com',
    'https://leclosdupetitsaintthomas.com',
    'https://www.leclosdupetitsaintthomas.com',
  ]);
  app.use(
    cors({
      credentials: true,
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
    })
  );
  // Session configuration with PostgreSQL store
  const isProduction = process.env.NODE_ENV === 'production';
  const store =
    options.sessionStore ??
    new (connectPgSimple(session))({
      createTableIfMissing: true,
      pool: new Pool({ connectionString: process.env.DATABASE_URL }),
      tableName: 'session',
    });

  app.use(
    session({
      cookie: {
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000,
        sameSite: 'lax',
        secure: isProduction,
      },
      resave: false,
      saveUninitialized: false,
      secret: process.env.SESSION_KEY ?? 'default-dev-key-change-in-production',
      store,
    })
  );
  app.use(passport.initialize());
  app.use(passport.session());
  app.use('/health', (_req, res) => {
    res.status(200).send('OK');
  });
  // One atomic admission budget shared by the public submission routes.
  const publicEmailLimit = buildPublicEmailLimit(options.publicEmailLimit);
  // Routes
  app.use('/auth', Auth({ dependencies, router: express.Router() }));
  app.use('/booking', Booking({ dependencies, publicEmailLimit, router: express.Router() }));
  app.use(
    '/newsletterSubscription',
    NewsletterSubscription({ dependencies, publicEmailLimit, router: express.Router() })
  );
  app.use('/contact', Contact({ dependencies, publicEmailLimit, router: express.Router() }));
  app.use('/make', Make({ dependencies, router: express.Router() }));
  app.use('/menu', Menu({ dependencies, router: express.Router() }));
  app.use('/announcement', Announcement({ dependencies, router: express.Router() }));
  app.use('/blocked-dates', BlockedDates({ dependencies, router: express.Router() }));
  app.use('*', buildHandleNotFound());
  app.use(buildHandleException(dependencies));
  return app;
};
