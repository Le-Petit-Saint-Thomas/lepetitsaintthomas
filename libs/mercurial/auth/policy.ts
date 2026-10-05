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
  if (normalizedEmail.length > 254 || !/^[^@\s]+@[^@\s]+$/.test(normalizedEmail)) return false;
  const atIndex = normalizedEmail.lastIndexOf("@");
  if (atIndex <= 0 || atIndex === normalizedEmail.length - 1) return false;
  return normalizedEmail.slice(atIndex + 1) === normalizeDomain(allowedDomain);
}

export function hasGoogleVerifiedEmailEvidence(
  user: { emailVerified: boolean },
  profile: GoogleProfile
): boolean {
  if (user.emailVerified !== true || !profile) return false;
  return profile.verified_email === true || profile.email_verified === true;
}

export function isAuthorizedStoredUser(
  user: { email: string; emailVerified: boolean } | null | undefined,
  hasGoogleAccount: boolean,
  allowedDomain = DEFAULT_ALLOWED_DOMAIN
): boolean {
  return (
    hasGoogleAccount &&
    user?.emailVerified === true &&
    isAllowedEmail(user.email, allowedDomain)
  );
}

export type ManagedGoogleIdentity = {
  subject: string;
  googleAccountId: string;
  email: string;
  name: string;
  image: string | null;
};

/** Trust only server-fetched Neon evidence, never client identity fields. */
export function managedGoogleIdentity(
  user: unknown,
  accounts: unknown,
  allowedDomain = DEFAULT_ALLOWED_DOMAIN,
): ManagedGoogleIdentity | null {
  if (!user || typeof user !== "object") return null;
  const candidate = user as Record<string, unknown>;
  if (candidate.emailVerified !== true || typeof candidate.email !== "string" ||
    !isAllowedEmail(candidate.email, allowedDomain) || typeof candidate.id !== "string" ||
    !candidate.id.trim() || candidate.id.length > 512 || candidate.id.includes("\0")) return null;

  // Only exclusively linked Google identities are eligible. Managed Auth must
  // separately disable every other sign-in method: account links cannot prove
  // whether a Google-linked user signed in through an OTP or magic link.
  if (!Array.isArray(accounts) || accounts.length !== 1) return null;
  const account = accounts[0] as Record<string, unknown> | null;
  if (!account || account.providerId !== "google" || typeof account.accountId !== "string" ||
    !account.accountId.trim() || account.accountId.length > 512 || account.accountId.includes("\0")) return null;

  return {
    subject: candidate.id,
    googleAccountId: account.accountId,
    email: candidate.email.trim().toLocaleLowerCase("en-US"),
    name: typeof candidate.name === "string" && candidate.name.trim() ? candidate.name.trim() : "Utilisateur",
    image: typeof candidate.image === "string" ? candidate.image : null,
  };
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
