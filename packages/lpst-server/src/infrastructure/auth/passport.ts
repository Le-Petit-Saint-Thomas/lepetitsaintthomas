import type { ILogger } from '@application/interfaces/i-logger';
import type { IUserRepository } from '@application/interfaces/i-user-repository';
import type { User } from '@domain/entities/user';
import passport from 'passport';
import type { Profile } from 'passport-google-oauth20';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';

import { getGoogleOAuthConfig } from './config';

interface PassportDependencies {
  userRepository: IUserRepository;
  logger: ILogger;
}

// Convert Prisma user to plain object to avoid serialization issues
const toPlainUser = (user: User): User => ({
  createdAt: user.createdAt,
  displayName: user.displayName,
  email: user.email,
  firstName: user.firstName,
  googleId: user.googleId,
  id: user.id,
  lastName: user.lastName,
  picture: user.picture,
  updatedAt: user.updatedAt,
});

const resolveProfileUser = async (
  profile: Profile,
  email: string,
  { userRepository, logger }: PassportDependencies
): Promise<User> => {
  const user = await userRepository.findByGoogleId(profile.id);
  if (user) {
    return userRepository.update(user.id, {
      displayName: profile.displayName || user.displayName,
      firstName: profile.name?.givenName || user.firstName,
      lastName: profile.name?.familyName || user.lastName,
      picture: profile.photos?.[0]?.value ?? user.picture,
    });
  }
  const created = await userRepository.create({
    displayName: profile.displayName || `${profile.name?.givenName} ${profile.name?.familyName}`,
    email,
    firstName: profile.name?.givenName || '',
    googleId: profile.id,
    lastName: profile.name?.familyName || '',
    picture: profile.photos?.[0]?.value ?? null,
  });
  logger.info({ context: { email }, message: 'New user created via Google OAuth' });
  return created;
};

export const configurePassport = ({ userRepository, logger }: PassportDependencies): void => {
  const config = getGoogleOAuthConfig();

  passport.use(
    new GoogleStrategy(
      {
        callbackURL: config.callbackURL,
        clientID: config.clientId,
        clientSecret: config.clientSecret,
        scope: ['profile', 'email'],
        state: true,
      },
      async (_accessToken, _refreshToken, profile: Profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;

          if (!email) {
            logger.error({ message: 'No email found in Google profile' });
            return done(null);
          }

          // Check if email domain is allowed
          const [, emailDomain] = email.split('@');
          if (emailDomain !== config.allowedDomain) {
            logger.warn({ message: `Unauthorized domain attempt: ${emailDomain}` });
            return done(null);
          }

          const user = await resolveProfileUser(profile, email, { logger, userRepository });

          return done(null, toPlainUser(user));
        } catch (error) {
          logger.error({
            error: error instanceof Error ? error.message : String(error),
            message: 'Error in Google OAuth strategy',
          });
          return done(error instanceof Error ? error : new Error(String(error)));
        }
      }
    )
  );

  // Serialize user ID to session
  passport.serializeUser((user: Express.User, done) => {
    done(null, user.id);
  });

  // Deserialize user from session
  passport.deserializeUser(async (id: string, done) => {
    try {
      const user = await userRepository.findById(id);
      if (!user) {
        return done(null);
      }
      done(null, toPlainUser(user));
    } catch (error) {
      logger.error({
        error: error instanceof Error ? error.message : String(error),
        message: 'Error deserializing user',
      });
      done(error);
    }
  });
};
