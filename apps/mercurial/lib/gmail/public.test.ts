import { describe, expect, test, vi } from "vitest";
import type { PublicGmailConnection } from "./public";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@lpst/mercurial-database", () => ({ database: { gmailConnection: { findMany } } }));
vi.mock("../importer/service", () => ({ importPdf: vi.fn() }));

import { listGmailConnections } from "./service";

describe("public Gmail status payload", () => {
  test("keeps tenant selection and strips private fields before returning the shared DTO", async () => {
    const connection = {
      id: "connection-1",
      userId: "user-1",
      emailAddress: "achats@example.test",
      status: "connected",
      syncState: "idle",
      syncProcessedMessages: 12,
      syncTotalMessages: 12,
      syncDiscoveredDocuments: 5,
      syncImportedDocuments: 3,
      syncDuplicateDocuments: 1,
      syncFailureCount: 1,
      lastSuccessfulSyncAt: new Date("2026-09-20T10:00:00.000Z"),
      lastAttemptedSyncAt: new Date("2026-09-20T10:00:00.000Z"),
      lastError: null,
      disconnectedAt: null,
      encryptedAccessToken: "private-access-token",
      encryptedRefreshToken: "private-refresh-token",
      googleAccountId: "private-google-id",
      historyId: "private-history-cursor",
      syncLeaseId: "private-lease",
    };
    const rows = [connection, { ...connection, id: "connection-2", userId: "user-2" }];
    // Deliberately return complete rows: the public projection must redact them,
    // even if a future database select retrieves additional internal fields.
    findMany.mockImplementation(async ({ where }: { where: { userId: string } }) => rows.filter((row) => row.userId === where.userId));

    const expected: PublicGmailConnection = {
      id: "connection-1",
      emailAddress: "achats@example.test",
      status: "connected",
      syncState: "idle",
      progress: { processedMessages: 12, totalMessages: 12 },
      discoveredDocuments: 5,
      importedDocuments: 3,
      duplicateDocuments: 1,
      failureCount: 1,
      lastSuccessfulSyncAt: "2026-09-20T10:00:00.000Z",
      lastAttemptedSyncAt: "2026-09-20T10:00:00.000Z",
    };
    expect(JSON.parse(JSON.stringify(await listGmailConnections("user-1")))).toEqual([expected]);
    expect(JSON.parse(JSON.stringify(await listGmailConnections("user-2")))).toEqual([{ ...expected, id: "connection-2" }]);
    expect(await listGmailConnections("user-without-mailbox")).toEqual([]);
  });
});
