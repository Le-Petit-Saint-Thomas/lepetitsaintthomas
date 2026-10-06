import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { decodeJwt } from "jose";
import type { PrismaClient } from "@lpst/mercurial-database";
import type { AuthDeadline } from "./deadline";
import { googleIdentity, isAllowedEmail } from "./policy";

export type VerifiedGoogle = {
  idToken: string;
  nonce: string;
  google: { subject: string; email: string };
};
type Configuration = {
  secret: string;
  origin: string;
  allowedDomain: string;
  clientId?: string;
  clientSecret?: string;
};

/** Each sign-in has its own already-verified token; no shared permissive verifier. */
export function createLocalAuth(database: PrismaClient, config: Configuration, verified?: VerifiedGoogle, deadline?: AuthDeadline): ReturnType<typeof betterAuth> {
  const eligible = (user: { email: string; emailVerified: boolean }) =>
    user.emailVerified === true && isAllowedEmail(user.email, config.allowedDomain);
  const options: BetterAuthOptions = {
    database: prismaAdapter(database, { provider: "postgresql", transaction: true }),
    baseURL: config.origin,
    secret: config.secret,
    trustedOrigins: [config.origin],
    logger: { disabled: true },
    telemetry: { enabled: false },
    emailAndPassword: { enabled: false },
    socialProviders: {
      google: {
        clientId: config.clientId ?? "unconfigured",
        clientSecret: config.clientSecret ?? "unconfigured",
        disableIdTokenSignIn: !verified,
        verifyIdToken: async (token, nonce) => {
          deadline?.signal.throwIfAborted();
          if (!verified || token !== verified.idToken || nonce !== verified.nonce) return false;
          // The bounded Google flow verified signature, issuer, audience, nonce
          // and expiry. Check its exact profile again before any database write.
          const claims = decodeJwt(token);
          const email = typeof claims.email === "string" ? claims.email.trim().toLocaleLowerCase("en-US") : null;
          return claims.sub === verified.google.subject && email === verified.google.email &&
            claims.email_verified === true && isAllowedEmail(verified.google.email, config.allowedDomain);
        },
      },
    },
    account: { accountLinking: { enabled: false }, encryptOAuthTokens: true, updateAccountOnSignIn: false },
    user: { changeEmail: { enabled: false }, deleteUser: { enabled: false } },
    session: { expiresIn: 7 * 24 * 60 * 60, cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: "database" },
    advanced: { useSecureCookies: new URL(config.origin).protocol === "https:" },
    // No nextCookies plugin: direct API cookies stay private until proof checks.
    databaseHooks: {
      user: {
        create: { before: async user => {
          deadline?.signal.throwIfAborted();
          return eligible(user) && verified?.google.email === user.email ? { data: user } : false;
        } },
        update: { before: async user => {
          deadline?.signal.throwIfAborted();
          if ((user.email !== undefined && !isAllowedEmail(user.email, config.allowedDomain)) || user.emailVerified === false) return false;
          return { data: user };
        } },
      },
      account: { create: { before: async account => {
        deadline?.signal.throwIfAborted();
        return verified && account.providerId === "google" && account.accountId === verified.google.subject
          ? { data: account } : false;
      } } },
      session: { create: { before: async session => {
        deadline?.signal.throwIfAborted();
        if (!verified) return false;
        const user = await database.user.findUnique({ where: { id: session.userId }, include: { accounts: true } });
        deadline?.signal.throwIfAborted();
        const identity = googleIdentity(user, user?.accounts, config.allowedDomain);
        return identity?.googleAccountId === verified.google.subject && identity.email === verified.google.email
          ? { data: session } : false;
      } } },
    },
  };
  return betterAuth(options);
}
