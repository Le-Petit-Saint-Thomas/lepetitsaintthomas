// Public mailbox status payload. Keep this module type-only and independent of server code.

export type GmailConnectionStatus = "connected" | "reauth_required" | "error" | "disconnected";
export type GmailSyncState = "idle" | "running" | "error";

export interface PublicGmailConnection {
  transport?: 'app-oauth' | 'codex-subscription';
  scheduleManaged?: boolean;
  id: string;
  emailAddress: string;
  status: GmailConnectionStatus;
  syncState: GmailSyncState;
  progress: { processedMessages: number; totalMessages: number };
  discoveredDocuments: number;
  importedDocuments: number;
  duplicateDocuments: number;
  failureCount: number;
  lastSuccessfulSyncAt?: string;
  lastAttemptedSyncAt?: string;
  lastError?: string;
  disconnectedAt?: string;
}
