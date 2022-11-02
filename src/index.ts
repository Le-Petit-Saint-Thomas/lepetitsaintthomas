import express, { Express, NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import passport from 'passport';
import {
  GoogleCallbackParameters,
  Profile,
  Strategy as GoogleStrategy,
  VerifyCallback,
} from 'passport-google-oauth20';

dotenv.config();

const app: Express = express();
const port = process.env.PORT || 8080;

app.use(express.json());
app.use(passport.initialize());
app.use(passport.session());

app.get('/', (req: Request, res: Response) => {
  res.send('Express + TypeScript Server');
});

passport.serializeUser((user: Express.User, done) => {
  done(null, user);
});

passport.deserializeUser((user: Express.User, done) => {
  done(null, user);
});

passport.use(
  <passport.Strategy>new GoogleStrategy(
    {
      clientID: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      callbackURL: '/auth/google/callback',
      passReqToCallback: true,
    },
    (
      req: Request,
      accessToken: string,
      refreshToken: string,
      params: GoogleCallbackParameters,
      profile: Profile,
      done: VerifyCallback,
    ) => {
      if (req.user) {
        console.log({ req, accessToken, refreshToken, params, profile, done });
      }
      return done(null, profile);
    },
  ),
);

app.get('/auth/google/failure', (req: Request, res: Response) => {
  res.send('Failed');
});

app.get('/auth/google/success', (req: Request, res: Response) => {
  res.send(`Welcome ${req?.user}`);
});

app.get(
  '/auth/google',
  passport.authenticate('google', { scope: ['email', 'profile'] }),
);

app.get(
  '/auth/google/callback',
  passport.authenticate('google', {
    successReturnToOrRedirect: '/auth/google/success',
    failureRedirect: '/auth/google/failure',
  }),
);

app.post('/logout', (req: Request, res: Response, next: NextFunction) => {
  // eslint-disable-next-line consistent-return
  req.logout(err => {
    if (err) {
      return next(err);
    }
    res.redirect('/');
  });
});

app.listen(port, () => {
  console.log(`⚡️[server]: Server is running at https://localhost:${port}`);
});
