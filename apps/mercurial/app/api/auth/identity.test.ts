import { describe, expect, test } from "vitest";
import type { PrismaClient } from "@lpst/mercurial-database";
import { resolveLocalUser } from "../../../../../libs/mercurial/auth/identity";
import { isAllowedEmail } from "../../../../../libs/mercurial/auth/policy";

const issuer = "https://synthetic.neonauth.example/neondb/auth";
const user = {
  id: "managed-user-1",
  email: "employe@lepetitsaintthomas.com",
  emailVerified: true,
  name: "Employé",
  image: null,
};
const accounts = [{ providerId: "google", accountId: "google-subject-1" }];

// The database is the external boundary. These doubles exercise identity policy
// and record preservation; real PostgreSQL lock behavior is tested separately.
function fixture({ verified = true, googleId = "google-subject-1", existing = true } = {}) {
  const now = new Date("2026-01-01T00:00:00Z");
  const users = existing ? [{ id: "local-user-1", name: "Nom conservé", email: user.email,
    emailVerified: verified, image: null, createdAt: now, updatedAt: now }] : [];
  const records = existing && googleId ? [{ id: "legacy-google", providerId: "google", accountId: googleId,
    userId: "local-user-1", accessToken: "encrypted-legacy-token", refreshToken: "encrypted-refresh-token" }] : [];
  const transaction = {
    $executeRaw: async () => 1,
    user: {
      findUnique: async ({ where }: any) => users.find((candidate) => candidate.id === where.id) ?? null,
      findMany: async ({ where }: any) => users.filter((candidate) => candidate.email.toLowerCase() === where.email.equals.toLowerCase()),
      create: async ({ data }: any) => { const created = { ...data, createdAt: now, updatedAt: now }; users.push(created); return created; },
    },
    account: {
      findUnique: async ({ where }: any) => records.find((candidate) => candidate.id === where.id) ?? null,
      findMany: async ({ where }: any) => records.filter((candidate) =>
        (!where.userId || candidate.userId === where.userId) &&
        (!where.providerId || candidate.providerId === where.providerId)),
      create: async ({ data }: any) => { records.push(data); return data; },
    },
  };
  const database = { $transaction: async (work: (tx: typeof transaction) => Promise<unknown>) => work(transaction) } as unknown as Pick<PrismaClient, "$transaction">;
  return { database, users, records };
}

function resolve(database: Pick<PrismaClient, "$transaction">, overrides: Record<string, unknown> = {}) {
  return resolveLocalUser({ issuer, user, accounts, ...overrides }, database);
}

describe("liaison locale de l’identité Google gérée par Neon", () => {
  test("une adresse mal formée ne contourne pas le domaine exact", () => {
    expect(isAllowedEmail("employe@@lepetitsaintthomas.com")).toBe(false);
    expect(isAllowedEmail("employe autre@lepetitsaintthomas.com")).toBe(false);
  });

  test.each([
    { emailVerified: false },
    { emailVerified: "true" },
    { email: "employe@example.test" },
    { email: "employe@lepetitsaintthomas.com.evil.test" },
    { id: "" },
  ])("refuse l’identité non vérifiée ou non autorisée avant toute écriture: %j", async (change) => {
    const data = fixture();
    expect(await resolve(data.database, { user: { ...user, ...change } })).toBeNull();
    expect(data.records).toHaveLength(1);
  });

  test.each([
    { providers: [] },
    { providers: [{ providerId: "credential", accountId: "credential-user" }] },
    { providers: [...accounts, { providerId: "credential", accountId: "credential-user" }] },
    { providers: [...accounts, { providerId: "github", accountId: "github-user" }] },
    { providers: [{ providerId: "google", accountId: "" }] },
  ])("refuse une identité sans preuve Google exclusive: %j", async ({ providers }) => {
    const data = fixture();
    expect(await resolve(data.database, { accounts: providers })).toBeNull();
    expect(data.records).toHaveLength(1);
  });

  test("conserve l’identifiant local et les jetons Google existants", async () => {
    const data = fixture();
    const legacy = { ...data.records[0] };
    const result = await resolve(data.database, { user: { ...user, email: "Employe@LePetitSaintThomas.com" } });
    expect(result?.id).toBe("local-user-1");
    expect(result?.name).toBe("Nom conservé");
    expect(data.records[0]).toEqual(legacy);
    expect(data.records.filter((record) => record.providerId === "neon-auth")).toHaveLength(1);
  });

  test.each([
    { verified: false },
    { googleId: "different-google-subject" },
    { googleId: "" },
  ])("un compte local incompatible ne peut pas être repris par son adresse: %j", async (options) => {
    const data = fixture(options);
    expect(await resolve(data.database)).toBeNull();
    expect(data.records.some((record) => record.providerId === "neon-auth")).toBe(false);
  });

  test("refuse les doublons locaux de casse au lieu de choisir un locataire", async () => {
    const data = fixture();
    data.users.push({ ...data.users[0]!, id: "other-local-user", email: "Employe@LePetitSaintThomas.com" });
    expect(await resolve(data.database)).toBeNull();
    expect(data.records).toHaveLength(1);
  });

  test("une liaison persistante ne peut changer d’utilisateur Neon, de branche ou d’adresse", async () => {
    const data = fixture();
    expect((await resolve(data.database))?.id).toBe("local-user-1");
    expect(await resolve(data.database, { user: { ...user, id: "different-managed-user" } })).toBeNull();
    expect(await resolve(data.database, { issuer: "https://other.neonauth.example/neondb/auth" })).toBeNull();
    expect(await resolve(data.database, { user: { ...user, email: "autre@lepetitsaintthomas.com" } })).toBeNull();
    expect(await resolve(data.database, { accounts: [{ providerId: "google", accountId: "different-google-subject" }] })).toBeNull();
    expect(data.users).toHaveLength(1);
    expect(data.records).toHaveLength(2);
  });

  test("crée une identité locale stable pour une nouvelle adresse Google vérifiée sans copier de jetons", async () => {
    const data = fixture({ existing: false });
    const first = await resolve(data.database);
    const second = await resolve(data.database);
    expect(first?.id).toBeTruthy();
    expect(first?.id).not.toBe(user.id);
    expect(second?.id).toBe(first?.id);
    expect(data.users).toHaveLength(1);
    expect(data.records.map((record) => record.providerId).sort()).toEqual(["google", "neon-auth"]);
    expect(data.records.every((record) => !record.accessToken && !record.refreshToken)).toBe(true);
  });
});
