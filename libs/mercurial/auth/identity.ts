import { createHash, randomUUID } from "node:crypto";
import type { PrismaClient, User } from "@lpst/mercurial-database";
import { DEFAULT_ALLOWED_DOMAIN, isAuthorizedStoredUser, managedGoogleIdentity } from "./policy";

const MANAGED_PROVIDER = "neon-auth";
const userSelection = { id: true, email: true, emailVerified: true, name: true, image: true,
  createdAt: true, updatedAt: true } as const;

export type LocalUser = Pick<User, keyof typeof userSelection>;

function canonicalIssuer(value: string): string {
  let parsed: URL;
  try { parsed = new URL(value); }
  catch { throw new Error("Invalid managed authentication issuer."); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("Invalid managed authentication issuer.");
  }
  return parsed.href.replace(/\/$/, "");
}

/**
 * Pin a verified managed identity to a stable local user. The legacy Google
 * subject must agree as well as the email: corporate email can be reassigned.
 * Memberships, Gmail consent, legacy credentials and business data are untouched.
 */
export async function resolveLocalUser({ issuer, user, accounts, allowedDomain = DEFAULT_ALLOWED_DOMAIN }: {
  issuer: string;
  user: unknown;
  accounts: unknown;
  allowedDomain?: string;
}, database: Pick<PrismaClient, "$transaction">, { signal }: { signal?: AbortSignal } = {}): Promise<LocalUser | null> {
  signal?.throwIfAborted();
  const identity = managedGoogleIdentity(user, accounts, allowedDomain);
  if (!identity) return null;
  const accountId = JSON.stringify([canonicalIssuer(issuer), identity.subject]);
  const bindingId = `neon_${createHash("sha256").update(accountId).digest("hex")}`;

  return database.$transaction(async (tx) => {
    signal?.throwIfAborted();
    // The account schema predates managed auth and has no composite identity
    // uniqueness. Deterministic primary keys plus transaction locks serialize
    // the subject and normalized email without rewriting a legacy migration.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`mercurial-auth-subject:${accountId}`}, 0))`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`mercurial-auth-email:${identity.email}`}, 0))`;
    const binding = await tx.account.findUnique({ where: { id: bindingId },
      select: { id: true, providerId: true, accountId: true, userId: true } });
    if (binding && (binding.providerId !== MANAGED_PROVIDER || binding.accountId !== accountId)) return null;

    const matches = binding
      ? [await tx.user.findUnique({ where: { id: binding.userId }, select: userSelection })].filter((value) => value !== null)
      : await tx.user.findMany({ where: { email: { equals: identity.email, mode: "insensitive" } }, select: userSelection });
    if (matches.length > 1 || (binding && matches.length !== 1)) return null;

    let localUser = matches[0];
    if (localUser) {
      const googleAccounts = await tx.account.findMany({ where: { userId: localUser.id, providerId: "google" }, select: { accountId: true } });
      const sameGoogleIdentity = googleAccounts.length > 0 && googleAccounts.every((account) => account.accountId === identity.googleAccountId);
      if (!isAuthorizedStoredUser(localUser, sameGoogleIdentity, allowedDomain) ||
        localUser.email.trim().toLocaleLowerCase("en-US") !== identity.email) return null;
      const managedBindings = await tx.account.findMany({ where: { userId: localUser.id, providerId: MANAGED_PROVIDER }, select: { id: true } });
      if (binding ? managedBindings.length !== 1 || managedBindings[0]?.id !== bindingId : managedBindings.length !== 0) return null;
    } else {
      localUser = await tx.user.create({ data: { id: randomUUID(), email: identity.email, emailVerified: true,
        name: identity.name, image: identity.image }, select: userSelection });
      // Token-free provider evidence keeps existing local Google authorization
      // consumers compatible. Gmail tokens remain in their separate consent table.
      await tx.account.create({ data: { id: randomUUID(), userId: localUser.id,
        providerId: "google", accountId: identity.googleAccountId } });
    }

    signal?.throwIfAborted();
    if (!binding) await tx.account.create({ data: { id: bindingId, userId: localUser.id,
      providerId: MANAGED_PROVIDER, accountId } });
    // A response deadline must not commit an identity change after a delayed
    // transaction resumes. Throwing here rolls back any token-free inserts.
    signal?.throwIfAborted();
    return localUser;
  }, { maxWait: 10_000, timeout: 20_000 });
}
