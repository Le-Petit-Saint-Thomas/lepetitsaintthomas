import "server-only";

import { prismaAdapter } from "@better-auth/prisma-adapter";
import { database } from "@repo/database";
import { betterAuth } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { keys } from "./keys";
import {
  DEFAULT_ALLOWED_DOMAIN,
  isAllowedEmail,
  isAuthorizedStoredUser,
  validateGoogleUser,
} from "./policy";

const environment = keys();
const allowedDomain = environment.AUTH_ALLOWED_DOMAIN ?? DEFAULT_ALLOWED_DOMAIN;

function trustedOrigins(): string[] {
  const configured = environment.BETTER_AUTH_TRUSTED_ORIGINS
    ?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const origins = [baseURL, ...(configured ?? [])].map((origin) => {
    const parsed = new URL(origin);
    if (!/^https?:$/.test(parsed.protocol) || parsed.pathname !== "/") {
      throw new Error("BETTER_AUTH_TRUSTED_ORIGINS must contain exact origins");
    }
    return parsed.origin;
  });
  return [...new Set(origins)];
}

function requireProductionSetting(value: string | undefined, name: string): string {
  if (process.env.NODE_ENV === "production" && !value) {
    throw new Error(`${name} must be configured in production.`);
  }
  return value ?? "";
}

const configuredBaseURL = requireProductionSetting(
  environment.BETTER_AUTH_URL,
  "BETTER_AUTH_URL"
);
const baseURL = configuredBaseURL || "http://localhost:3000";
requireProductionSetting(environment.BETTER_AUTH_SECRET, "BETTER_AUTH_SECRET");

const googleClientId = requireProductionSetting(
  environment.GOOGLE_CLIENT_ID,
  "GOOGLE_CLIENT_ID"
);
const googleClientSecret = requireProductionSetting(
  environment.GOOGLE_CLIENT_SECRET,
  "GOOGLE_CLIENT_SECRET"
);

function isAuthorizedSessionUser(
  user: { id: string; email: string; emailVerified: boolean } | null | undefined
): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      isAllowedEmail(user.email, allowedDomain)
  );
}

async function hasGoogleAccount(userId: string): Promise<boolean> {
  const account = await database.account.findFirst({
    where: { userId, providerId: "google" },
    select: { id: true },
  });
  return Boolean(account);
}

export const auth = betterAuth({
  appName: "Famille Stock",
  baseURL,
  basePath: "/api/auth",
  secret: environment.BETTER_AUTH_SECRET,
  database: prismaAdapter(database, { provider: "postgresql" }),
  socialProviders: {
    google: {
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      hd: allowedDomain,
      prompt: "select_account",
    },
  },
  emailAndPassword: { enabled: false },
  user: {
    changeEmail: { enabled: false },
    deleteUser: { enabled: false },
    validateUserInfo: async ({ user, source }) => {
      if (source.oauth?.providerId !== "google") {
        return {
          error: "provider_not_allowed",
          errorDescription: "Seul Google est autorisé.",
        };
      }

      return validateGoogleUser({
        email: user.email,
        emailVerified: user.emailVerified === true,
        profile: source.oauth.profile,
        allowedDomain,
      });
    },
  },
  account: {
    accountLinking: {
      enabled: false,
      disableImplicitLinking: true,
      allowDifferentEmails: false,
    },
    encryptOAuthTokens: true,
    storeStateStrategy: "database",
  },
  session: {
    storeSessionInDatabase: true,
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 10,
    max: 100,
    customRules: {
      "/sign-in/social": { window: 60, max: 10 },
      "/callback/:id": { window: 60, max: 20 },
    },
  },
  trustedOrigins: trustedOrigins(),
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production",
    disableCSRFCheck: false,
    disableOriginCheck: false,
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip"],
    },
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const user = await database.user.findUnique({
            where: { id: session.userId },
            select: { email: true, emailVerified: true },
          });
          const linkedToGoogle = await hasGoogleAccount(session.userId);
          return isAuthorizedStoredUser(user, linkedToGoogle, allowedDomain);
        },
      },
    },
  },
  hooks: {
    after: createAuthMiddleware(async (context) => {
      if (context.path !== "/get-session") return;
      const session = context.context.session;
      if (!session) return;

      const user = await database.user.findUnique({
        where: { id: session.user.id },
        select: { email: true, emailVerified: true },
      });
      const linkedToGoogle = await hasGoogleAccount(session.user.id);
      if (isAuthorizedStoredUser(user, linkedToGoogle, allowedDomain)) return;

      await context.context.internalAdapter.deleteSession(session.session.token);
      return context.json(null);
    }),
  },
  plugins: [nextCookies()],
});

export type Auth = typeof auth;
export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session.user;

export async function getSession(requestHeaders?: Headers, reportFailure?: (error: unknown) => void): Promise<Session | null> {
  try {
    const currentSession = await auth.api.getSession({
      headers: requestHeaders ?? (await headers()),
    });
    if (!currentSession || !isAuthorizedSessionUser(currentSession.user)) {
      return null;
    }

    if (!(await hasGoogleAccount(currentSession.user.id))) return null;
    return currentSession;
  } catch (error) {
    // Authentication failures must fail closed without exposing database or token details.
    reportFailure?.(error);
    return null;
  }
}

export { isAllowedEmail, isAuthorizedStoredUser, validateGoogleUser } from "./policy";
