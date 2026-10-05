import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createDatabase } from "../../../../../libs/mercurial/database/client";
import { resolveLocalUser } from "../../../../../libs/mercurial/auth/identity";

// Only the repository's explicitly supplied disposable PostgreSQL URL is used.
const url = process.env.MERCURIAL_TEST_DATABASE_URL;
const database = url ? createDatabase(url) : undefined;
const suite = database ? describe : describe.skip;
const issuer = "https://synthetic.neonauth.example/neondb/auth";
const prefix = randomUUID();
const localId = `${prefix}-local`;
const email = `${prefix}@lepetitsaintthomas.com`;
const googleId = `${prefix}-google`;
const managedUser = { id: `${prefix}-managed`, email, emailVerified: true, name: "Managed synthetic user", image: null };
const accounts = [{ providerId: "google", accountId: googleId }];

suite("liaison Neon Auth dans PostgreSQL avec conservation des données", () => {
  beforeAll(async () => {
    await database!.user.create({ data: { id: localId, email, emailVerified: true, name: "Legacy synthetic user" } });
    await database!.account.create({ data: { id: `${prefix}-legacy-google`, providerId: "google", accountId: googleId,
      userId: localId, accessToken: "synthetic-encrypted-google", refreshToken: "synthetic-encrypted-refresh" } });
    await database!.establishment.create({ data: { id: `${prefix}-establishment`, name: "Synthetic establishment" } });
    await database!.establishmentMember.create({ data: { id: `${prefix}-membership`, establishmentId: `${prefix}-establishment`, userId: localId, role: "owner" } });
    await database!.session.create({ data: { id: `${prefix}-legacy-session`, token: `${prefix}-synthetic-legacy-token`, userId: localId, expiresAt: new Date("2035-01-01") } });
    await database!.gmailConnection.create({ data: { id: `${prefix}-gmail`, userId: localId, googleAccountId: googleId,
      establishmentId: `${prefix}-establishment`, emailAddress: email, scope: "synthetic-gmail-readonly",
      encryptedAccessToken: "synthetic-encrypted-gmail", encryptedRefreshToken: "synthetic-encrypted-gmail-refresh", historyId: "synthetic-history" } });
  });
  afterAll(async () => database!.$disconnect());

  test("l’accès géré reprend exactement l’utilisateur, ses adhésions, ses sessions et son consentement Gmail", async () => {
    const legacyAccount = await database!.account.findUniqueOrThrow({ where: { id: `${prefix}-legacy-google` } });
    const legacySession = await database!.session.findUniqueOrThrow({ where: { id: `${prefix}-legacy-session` } });
    const membership = await database!.establishmentMember.findUniqueOrThrow({ where: { id: `${prefix}-membership` } });
    const connection = await database!.gmailConnection.findUniqueOrThrow({ where: { id: `${prefix}-gmail` } });
    const resolved = await Promise.all([1, 2].map(() => resolveLocalUser({ issuer, user: managedUser, accounts }, database!)));
    expect(resolved.map((user) => user?.id)).toEqual([localId, localId]);
    expect(await database!.account.findUnique({ where: { id: legacyAccount.id } })).toEqual(legacyAccount);
    expect(await database!.session.findUnique({ where: { id: legacySession.id } })).toEqual(legacySession);
    expect(await database!.establishmentMember.findUnique({ where: { id: membership.id } })).toEqual(membership);
    expect(await database!.gmailConnection.findUnique({ where: { id: connection.id } })).toEqual(connection);
    expect(await database!.account.count({ where: { userId: localId, providerId: "neon-auth" } })).toBe(1);
  });

  test("plusieurs premières connexions d’une nouvelle adresse créent une seule identité locale", async () => {
    const newEmail = `${prefix}-fresh@lepetitsaintthomas.com`;
    const newUser = { ...managedUser, id: `${prefix}-fresh-managed`, email: newEmail };
    const managedAccounts = [{ providerId: "google", accountId: `${prefix}-fresh-google` }];
    const resolved = await Promise.all([newEmail, newEmail.toUpperCase(), newEmail].map((value) =>
      resolveLocalUser({ issuer, user: { ...newUser, email: value }, accounts: managedAccounts }, database!)));
    expect(resolved.every((user) => user?.id === resolved[0]?.id)).toBe(true);
    expect(resolved[0]?.id).toBeTruthy();
    expect(resolved[0]?.id).not.toBe(newUser.id);
    expect(await database!.user.count({ where: { email: { equals: newEmail, mode: "insensitive" } } })).toBe(1);
    const localAccounts = await database!.account.findMany({ where: { userId: resolved[0]!.id } });
    expect(localAccounts.map((account) => account.providerId).sort()).toEqual(["google", "neon-auth"]);
    expect(localAccounts.every((account) => !account.accessToken && !account.refreshToken)).toBe(true);
  });

  test("deux identités Neon concurrentes ne peuvent s’approprier le même compte local", async () => {
    const raceLocal = `${prefix}-race-local`, raceEmail = `${prefix}-race@lepetitsaintthomas.com`;
    await database!.user.create({ data: { id: raceLocal, email: raceEmail, emailVerified: true, name: "Synthetic race user" } });
    await database!.account.create({ data: { id: `${prefix}-race-google`, providerId: "google", accountId: googleId, userId: raceLocal } });
    const resolved = await Promise.all(["first", "second"].map((subject) => resolveLocalUser({ issuer,
      user: { ...managedUser, id: `${prefix}-race-${subject}`, email: raceEmail }, accounts }, database!)));
    expect(resolved.filter(Boolean).map((user) => user?.id)).toEqual([raceLocal]);
    expect(resolved.filter((user) => user === null)).toHaveLength(1);
    expect(await database!.account.count({ where: { userId: raceLocal, providerId: "neon-auth" } })).toBe(1);
  });
});
