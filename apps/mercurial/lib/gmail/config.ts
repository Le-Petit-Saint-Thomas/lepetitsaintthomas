import { isAllowedEmail } from "@lpst/mercurial-auth/policy";

export const GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const GMAIL_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
export const GMAIL_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const GMAIL_REVOKE_ENDPOINT = "https://oauth2.googleapis.com/revoke";
export const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1";

export const HISTORY_MONTH_OPTIONS = [8, 12, 18, 24] as const;
export type HistoryMonths = (typeof HISTORY_MONTH_OPTIONS)[number];

export interface GmailRuntimeConfig {
  clientId: string;
  clientSecret: string;
  redirectURI: string;
  cronSecret: string;
  initialSyncDays: number;
  allowedDomain: string;
}

export function gmailCronSecret(): string {
  return process.env.GMAIL_CRON_SECRET?.trim() || process.env.CRON_SECRET?.trim() || "";
}

export function daysForHistoryMonths(months: number): number {
  const bounded = Number.isFinite(months) ? Math.min(24, Math.max(1, months)) : 12;
  return Math.round(bounded * 30.4375);
}

export function gmailInitialSyncDays(): number {
  const parsedDays = Number.parseInt(process.env.GMAIL_INITIAL_SYNC_DAYS ?? String(daysForHistoryMonths(12)), 10);
  return Number.isInteger(parsedDays) ? Math.min(daysForHistoryMonths(24), Math.max(7, parsedDays)) : daysForHistoryMonths(12);
}

export function formatGmailDate(value: Date): string {
  const year = value.getUTCFullYear();
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${year}/${month}/${day}`;
}

export function gmailHistoryQuery(options: { days: number; after?: Date; before?: Date }): string {
  const parts = ["-in:spam", "-in:trash"];
  if (options.after) parts.push(`after:${formatGmailDate(options.after)}`);
  else parts.push(`newer_than:${Math.max(1, Math.round(options.days))}d`);
  if (options.before) parts.push(`before:${formatGmailDate(options.before)}`);
  return parts.join(" ");
}

function required(value: string | undefined, name: string): string {
  if (value?.trim()) return value.trim();
  throw new Error(`${name} n'est pas configuré.`);
}

export function gmailConfig(requestURL?: string): GmailRuntimeConfig {
  const configuredBase = process.env.MERCURIAL_URL?.trim() || requestURL || "http://localhost:3000";
  const base = new URL(configuredBase);
  const redirectURI = process.env.GMAIL_OAUTH_REDIRECT_URI?.trim() || new URL("/api/mailboxes/google/callback", base).toString();
  return {
    clientId: required(process.env.GOOGLE_CLIENT_ID, "GOOGLE_CLIENT_ID"),
    clientSecret: required(process.env.GOOGLE_CLIENT_SECRET, "GOOGLE_CLIENT_SECRET"),
    redirectURI,
    cronSecret: gmailCronSecret(),
    initialSyncDays: gmailInitialSyncDays(),
    allowedDomain: process.env.AUTH_ALLOWED_DOMAIN?.trim() || "lepetitsaintthomas.com",
  };
}

export function hasOnlyGmailReadonlyScope(scope: string | undefined): boolean {
  const scopes = (scope ?? "").split(/\s+/u).filter(Boolean);
  return scopes.length === 1 && scopes[0] === GMAIL_READONLY_SCOPE;
}

export function normalizeMailboxEmail(email: string): string {
  return email.trim().toLocaleLowerCase("en-US");
}

export function isAllowedMailboxEmail(email: string, allowedDomain: string): boolean {
  return isAllowedEmail(email, allowedDomain);
}

export function sanitizeOAuthRedirectPath(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  return value.slice(0, 200);
}
