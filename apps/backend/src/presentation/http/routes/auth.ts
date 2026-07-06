import { IRouter, Request, Response, NextFunction } from 'express';
import passport from 'passport';
import { Dependencies } from '@presentation/container';
import { getGoogleOAuthConfig } from '@infrastructure/auth/config';
import { User } from '@domain/entities';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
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
      scope: ['profile', 'email'],
      prompt: 'select_account',
    }),
  );

  // Google OAuth callback
  router.get('/google/callback', (req: Request, res: Response, next: NextFunction) => {
    passport.authenticate('google', (err: Error | null, user: User | undefined) => {
      if (err) {
        logger.error({ message: 'OAuth authentication error', error: err.message });
        return res.redirect(`${config.clientURL}/admin?error=auth_error`);
      }

      if (!user) {
        return res.redirect(`${config.clientURL}/admin?error=auth_failed`);
      }

      req.logIn(user, (loginErr) => {
        if (loginErr) {
          logger.error({ message: 'Error during login', error: loginErr.message });
          return res.redirect(`${config.clientURL}/admin?error=login_error`);
        }
        return res.redirect(`${config.clientURL}/admin`);
      });
    })(req, res, next);
  });

  // Get current user
  router.get('/me', isAuthenticated, (req: Request, res: Response) => {
    const user = req.user as User;
    res.json({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      firstName: user.firstName,
      lastName: user.lastName,
      picture: user.picture,
    });
  });

  // Check authentication status
  router.get('/status', (req: Request, res: Response) => {
    if (req.isAuthenticated && req.isAuthenticated()) {
      const user = req.user as User;
      res.json({
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          firstName: user.firstName,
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
        logger.error({ message: 'Error during logout', error: err.message });
        return res.status(500).json({ error: 'Logout failed' });
      }
      req.session.destroy((destroyErr) => {
        if (destroyErr) {
          logger.error({ message: 'Error destroying session', error: destroyErr.message });
        }
        res.clearCookie('connect.sid');
        return res.json({ success: true });
      });
    });
  });

  router.get('/logout', (req: Request, res: Response) => {
    req.logout((err) => {
      if (err) {
        logger.error({ message: 'Error during logout', error: err.message });
        return res.redirect(`${config.clientURL}/admin?error=logout_failed`);
      }
      req.session.destroy((destroyErr) => {
        if (destroyErr) {
          logger.error({ message: 'Error destroying session', error: destroyErr.message });
        }
        res.clearCookie('connect.sid');
        return res.redirect(`${config.clientURL}/admin`);
      });
    });
  });

  return router;
};
