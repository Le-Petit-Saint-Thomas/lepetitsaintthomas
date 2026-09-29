import type { User } from "better-auth";

export const DEFAULT_ALLOWED_DOMAIN = "lepetitsaintthomas.com";

type GoogleProfile = Record<string, unknown> | undefined;

function normalizeDomain(domain: string): string {
  return domain.trim().toLocaleLowerCase("en-US").replace(/^@/, "");
}

export function isAllowedEmail(
  email: string | null | undefined,
  allowedDomain = DEFAULT_ALLOWED_DOMAIN
): boolean {
  if (!email) return false;
  const normalizedEmail = email.trim().toLocaleLowerCase("en-US");
  const atIndex = normalizedEmail.lastIndexOf("@");
  if (atIndex <= 0 || atIndex === normalizedEmail.length - 1) return false;
  return normalizedEmail.slice(atIndex + 1) === normalizeDomain(allowedDomain);
}

export function hasGoogleVerifiedEmailEvidence(
  user: Pick<User, "emailVerified">,
  profile: GoogleProfile
): boolean {
  if (user.emailVerified !== true || !profile) return false;
  return profile.verified_email === true || profile.email_verified === true;
}

export function isAuthorizedStoredUser(
  user: Pick<User, "email" | "emailVerified"> | null | undefined,
  hasGoogleAccount: boolean,
  allowedDomain = DEFAULT_ALLOWED_DOMAIN
): boolean {
  return (
    hasGoogleAccount &&
    user?.emailVerified === true &&
    isAllowedEmail(user.email, allowedDomain)
  );
}

export function validateGoogleUser({
  email,
  emailVerified,
  profile,
  allowedDomain = DEFAULT_ALLOWED_DOMAIN,
}: {
  email: string | null | undefined;
  emailVerified: boolean;
  profile?: GoogleProfile;
  allowedDomain?: string;
}): { error: string; errorDescription: string } | undefined {
  if (!isAllowedEmail(email, allowedDomain)) {
    return {
      error: "email_domain_not_allowed",
      errorDescription: "Utilisez une adresse Google professionnelle autorisée.",
    };
  }

  if (!hasGoogleVerifiedEmailEvidence({ emailVerified }, profile)) {
    return {
      error: "email_not_verified",
      errorDescription: "Google doit confirmer cette adresse e-mail.",
    };
  }
}
