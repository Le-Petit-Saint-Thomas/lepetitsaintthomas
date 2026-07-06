// import express, { Express, NextFunction, Request, Response } from 'express';
// import dotenv from 'dotenv';
// import passport from 'passport';
// import session from 'express-session';
// import cors from 'cors';
// import {
//   GoogleCallbackParameters,
//   Profile,
//   Strategy as GoogleStrategy,
//   VerifyCallback,
// } from 'passport-google-oauth20';

// // TODO: Split this into DDD layers
// dotenv.config();

// const app: Express = express();
// const port = process.env.PORT || 8080;

// // Middleware
// app.use(express.json());
// app.use(cors());
// app.use(
//   session({
//     secret: 'keyboard cat',
//     resave: false,
//     saveUninitialized: true,
//     cookie: { secure: true },
//   }),
// );
// app.use(passport.initialize());
// app.use(passport.session());

// app.get('/', (req: Request, res: Response) => {
//   res.send('Express + TypeScript Server');
// });

// passport.serializeUser((user: Express.User, done: (arg0: null, arg1: Express.User) => void) => {
//   done(null, user);
// });

// passport.deserializeUser((user: Express.User, done: (arg0: null, arg1: Express.User) => void) => {
//   done(null, user);
// });

// passport.use(
//   <passport.Strategy>new GoogleStrategy(
//     {
//       clientID: process.env.GOOGLE_CLIENT_ID || '',
//       clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
//       callbackURL: '/auth/google/callback',
//       passReqToCallback: true,
//     },
//     (
//       req: Request,
//       accessToken: string,
//       refreshToken: string,
//       params: GoogleCallbackParameters,
//       profile: Profile,
//       done: VerifyCallback,
//     ) => {
//       console.log(profile);
//       done(null, profile);
//     },
//   ),
// );

// app.get('/auth/google/failure', (req: Request, res: Response) => {
//   res.send('Failed');
// });

// app.get('/auth/google/success', (req: Request, res: Response) => {
//   console.log({ req, res });
//   res.send(`Welcome ${req.user}`);
// });

// app.get('/auth/google', passport.authenticate('google', { scope: ['email', 'profile'] }));

// app.get(
//   '/auth/google/callback',
//   passport.authenticate('google', {
//     successReturnToOrRedirect: '/auth/google/success',
//     failureRedirect: '/auth/google/failure',
//   }),
// );

// app.post('/logout', (req: Request, res: Response, next: NextFunction) => {
//   // eslint-disable-next-line consistent-return
//   req.logout((err) => {
//     if (err) {
//       return next(err);
//     }
//     res.redirect('/');
//   });
// });

// app.listen(port, () => {
//   console.log(`⚡️[server]: Server is running at http://localhost:${port}`);
// });
