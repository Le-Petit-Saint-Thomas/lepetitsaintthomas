import type { User } from '@domain/entities/user';
import { getGoogleOAuthConfig } from '@infrastructure/auth/config';
import type { Dependencies } from '@presentation/container';
import type { IRouter, Request, Response, NextFunction } from 'express';
import passport from 'passport';

declare global {
  // oxlint-disable-next-line typescript/no-namespace
  namespace Express {
    interface User {
      id: string;
      googleId: string;
      email: string;
      displayName: string;
      firstName: string;
      lastName: string;
      picture: string | null;
      createdAt: Date;
      updatedAt: Date;
    }
  }
}

export const isAuthenticated = (req: Request, res: Response, next: NextFunction) => {
  if (req.isAuthenticated && req.isAuthenticated()) {
    return next();
  }
  return res.status(401).json({ error: 'Not authenticated' });
};

export const Auth = ({ dependencies, router }: { dependencies: Dependencies; router: IRouter }) => {
  const { logger } = dependencies;
  const config = getGoogleOAuthConfig();

  // Initiate Google OAuth login
  router.get(
    '/google',
    passport.authenticate('google', {
      prompt: 'select_account',
      scope: ['profile', 'email'],
    })
  );

  // Google OAuth callback
  router.get('/google/callback', (req: Request, res: Response, next: NextFunction) => {
    passport.authenticate('google', (err: Error | null, user: User | undefined) => {
      if (err) {
        logger.error({ error: err.message, message: 'OAuth authentication error' });
        return res.redirect(`${config.adminClientURL}?error=auth_error`);
      }

      if (!user) {
        return res.redirect(`${config.adminClientURL}?error=auth_failed`);
      }

      req.logIn(user, (loginErr) => {
        if (loginErr) {
          logger.error({ error: loginErr.message, message: 'Error during login' });
          return res.redirect(`${config.adminClientURL}?error=login_error`);
        }
        return res.redirect(`${config.adminClientURL}`);
      });
    })(req, res, next);
  });

  // Get current user
  router.get('/me', isAuthenticated, (req: Request, res: Response) => {
    const { user } = req;
    if (!user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    res.json({
      displayName: user.displayName,
      email: user.email,
      firstName: user.firstName,
      id: user.id,
      lastName: user.lastName,
      picture: user.picture,
    });
  });

  // Check authentication status
  router.get('/status', (req: Request, res: Response) => {
    if (req.isAuthenticated && req.isAuthenticated() && req.user) {
      const { user } = req;
      res.json({
        authenticated: true,
        user: {
          displayName: user.displayName,
          email: user.email,
          firstName: user.firstName,
          id: user.id,
          lastName: user.lastName,
          picture: user.picture,
        },
      });
    } else {
      res.json({ authenticated: false });
    }
  });

  // Logout
  router.post('/logout', (req: Request, res: Response) => {
    req.logout((err) => {
      if (err) {
        logger.error({ error: err.message, message: 'Error during logout' });
        return res.status(500).json({ error: 'Logout failed' });
      }
      req.session.destroy((destroyErr) => {
        if (destroyErr) {
          logger.error({ error: destroyErr.message, message: 'Error destroying session' });
        }
        res.clearCookie('connect.sid');
        return res.json({ success: true });
      });
    });
  });

  router.get('/logout', (req: Request, res: Response) => {
    req.logout((err) => {
      if (err) {
        logger.error({ error: err.message, message: 'Error during logout' });
        return res.redirect(`${config.adminClientURL}?error=logout_failed`);
      }
      req.session.destroy((destroyErr) => {
        if (destroyErr) {
          logger.error({ error: destroyErr.message, message: 'Error destroying session' });
        }
        res.clearCookie('connect.sid');
        return res.redirect(`${config.adminClientURL}`);
      });
    });
  });

  return router;
};
