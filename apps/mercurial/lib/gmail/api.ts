import { GMAIL_API_BASE } from "./config";

export class GmailApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`Gmail API indisponible (${status}).`);
    this.name = "GmailApiError";
    this.status = status;
  }
}

export interface GmailProfile {
  emailAddress: string;
  historyId?: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId?: string;
}

export interface GmailMessageHeader {
  name?: string;
  value?: string;
}

export interface GmailMessagePart {
  partId?: string;
  mimeType?: string;
  filename?: string;
  headers?: GmailMessageHeader[];
  body?: { attachmentId?: string; data?: string; size?: number };
  parts?: GmailMessagePart[];
}

export interface GmailMessageResource {
  id: string;
  historyId?: string;
  internalDate?: string;
  payload?: GmailMessagePart;
}

export interface GmailHistoryRecord {
  id?: string;
  messages?: GmailMessageSummary[];
  messagesAdded?: Array<{ message?: GmailMessageSummary }>;
}

export interface GmailPage<T> {
  items: T[];
  nextPageToken?: string;
}

export interface GmailAttachmentPart {
  partPath: string;
  filename: string;
  mimeType: string;
  attachmentId?: string;
  data?: string;
}

async function request<T>(fetcher: typeof fetch, accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const response = await fetcher(`${GMAIL_API_BASE}${path}`, {
    ...init,
    headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}`, ...(init?.headers ?? {}) },
  });
  if (!response.ok) throw new GmailApiError(response.status);
  return (await response.json()) as T;
}

export interface GmailApi {
  getProfile(accessToken: string): Promise<GmailProfile>;
  listMessages(accessToken: string, query: string, pageToken?: string): Promise<GmailPage<GmailMessageSummary>>;
  listHistory(accessToken: string, startHistoryId: string, pageToken?: string): Promise<GmailPage<GmailHistoryRecord> & { historyId?: string }>;
  getMessage(accessToken: string, messageId: string): Promise<GmailMessageResource>;
  getAttachment(accessToken: string, messageId: string, attachmentId: string): Promise<{ data?: string; size?: number }>;
}

export function createGmailApi(fetcher: typeof fetch = fetch): GmailApi {
  return {
    getProfile: (token) => request<GmailProfile>(fetcher, token, "/users/me/profile"),
    listMessages: (token, query, pageToken) => {
      const params = new URLSearchParams({ maxResults: "100", q: query });
      if (pageToken) params.set("pageToken", pageToken);
      return request<{ messages?: GmailMessageSummary[]; nextPageToken?: string }>(fetcher, token, `/users/me/messages?${params.toString()}`).then((page) => ({ items: page.messages ?? [], nextPageToken: page.nextPageToken }));
    },
    listHistory: (token, startHistoryId, pageToken) => {
      const params = new URLSearchParams({ maxResults: "100", startHistoryId, historyTypes: "messageAdded" });
      if (pageToken) params.set("pageToken", pageToken);
      return request<{ history?: GmailHistoryRecord[]; nextPageToken?: string; historyId?: string }>(fetcher, token, `/users/me/history?${params.toString()}`).then((page) => ({ items: page.history ?? [], nextPageToken: page.nextPageToken, historyId: page.historyId }));
    },
    getMessage: (token, messageId) => request<GmailMessageResource>(fetcher, token, `/users/me/messages/${encodeURIComponent(messageId)}?format=full`),
    getAttachment: (token, messageId, attachmentId) => request<{ data?: string; size?: number }>(fetcher, token, `/users/me/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}`),
  };
}

function normalizeFilename(value: string | undefined, fallback: string): string {
  const basename = (value ?? "").split(/[\\/]/u).at(-1)?.trim() ?? "";
  return basename.replace(/[\u0000-\u001f<>:"|?*]/gu, "_").slice(0, 180) || fallback;
}

export function collectPdfParts(payload: GmailMessagePart | undefined): GmailAttachmentPart[] {
  const parts: GmailAttachmentPart[] = [];
  function visit(part: GmailMessagePart, path: string): void {
    const filename = normalizeFilename(part.filename, `piece-${path.replace(/\./gu, "-")}.pdf`);
    const mimeType = (part.mimeType ?? "").toLocaleLowerCase("en-US");
    const isPdf = mimeType === "application/pdf" || (typeof part.filename === "string" && filename.toLocaleLowerCase("en-US").endsWith(".pdf"));
    if (isPdf && (part.body?.attachmentId || part.body?.data)) {
      parts.push({ partPath: path, filename, mimeType: part.mimeType ?? "application/pdf", attachmentId: part.body?.attachmentId, data: part.body?.data });
    }
    for (const [index, child] of (part.parts ?? []).entries()) visit(child, child.partId || `${path}.${index + 1}`);
  }
  if (payload) visit(payload, payload.partId || "0");
  return parts;
}

export function decodeGmailData(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

export function headerValue(payload: GmailMessagePart | undefined, name: string): string | undefined {
  const header = payload?.headers?.find((candidate) => candidate.name?.toLocaleLowerCase("en-US") === name.toLocaleLowerCase("en-US"));
  return header?.value?.slice(0, 1000);
}
