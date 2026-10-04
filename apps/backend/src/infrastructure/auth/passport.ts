import passport from 'passport';
import { Strategy as GoogleStrategy, Profile } from 'passport-google-oauth20';
import { IUserRepository, ILogger } from '@application/interfaces';
import { User } from '@domain/entities';
import { getGoogleOAuthConfig } from './config';

interface PassportDependencies {
  userRepository: IUserRepository;
  logger: ILogger;
}

// Convert Prisma user to plain object to avoid serialization issues
const toPlainUser = (user: User): User => ({
  id: user.id,
  googleId: user.googleId,
  email: user.email,
  displayName: user.displayName,
  firstName: user.firstName,
  lastName: user.lastName,
  picture: user.picture,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

export const configurePassport = ({ userRepository, logger }: PassportDependencies): void => {
  const config = getGoogleOAuthConfig();

  passport.use(
    new GoogleStrategy(
      {
        clientID: config.clientId,
        clientSecret: config.clientSecret,
        callbackURL: config.callbackURL,
        scope: ['profile', 'email'],
        state: true,
      },
      async (_accessToken, _refreshToken, profile: Profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;

          if (!email) {
            logger.error({ message: 'No email found in Google profile' });
            return done(null, undefined);
          }

          // Check if email domain is allowed
          const emailDomain = email.split('@')[1];
          if (emailDomain !== config.allowedDomain) {
            logger.warn({ message: `Unauthorized domain attempt: ${emailDomain}` });
            return done(null, undefined);
          }

          // Find or create user
          let user = await userRepository.findByGoogleId(profile.id);

          if (!user) {
            user = await userRepository.create({
              googleId: profile.id,
              email,
              displayName:
                profile.displayName || `${profile.name?.givenName} ${profile.name?.familyName}`,
              firstName: profile.name?.givenName || '',
              lastName: profile.name?.familyName || '',
              picture: profile.photos?.[0]?.value ?? null,
            });
            logger.info({ message: 'New user created via Google OAuth', context: { email } });
          } else {
            user = await userRepository.update(user.id, {
              displayName: profile.displayName || user.displayName,
              firstName: profile.name?.givenName || user.firstName,
              lastName: profile.name?.familyName || user.lastName,
              picture: profile.photos?.[0]?.value ?? user.picture,
            });
          }

          return done(null, toPlainUser(user));
        } catch (error) {
          logger.error({
            message: 'Error in Google OAuth strategy',
            error: error instanceof Error ? error.message : String(error),
          });
          return done(error as Error);
        }
      },
    ),
  );

  // Serialize user ID to session
  passport.serializeUser((user: Express.User, done) => {
    done(null, (user as User).id);
  });

  // Deserialize user from session
  passport.deserializeUser(async (id: string, done) => {
    try {
      const user = await userRepository.findById(id);
      if (!user) {
        return done(null, undefined);
      }
      done(null, toPlainUser(user));
    } catch (error) {
      logger.error({
        message: 'Error deserializing user',
        error: error instanceof Error ? error.message : String(error),
      });
      done(error);
    }
  });
};
