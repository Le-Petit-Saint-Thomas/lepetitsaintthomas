import { randomBytes, randomUUID } from "node:crypto";
import { database } from "@lpst/mercurial-database";
import { GMAIL_AUTH_ENDPOINT, GMAIL_READONLY_SCOPE, gmailConfig, sanitizeOAuthRedirectPath } from "./config";
import { hashOAuthState } from "./crypto";

const STATE_TTL_MS = 10 * 60 * 1000;

export async function createGmailOAuthAuthorizationURL(userId: string, requestURL: string, returnTo?: string): Promise<string> {
  const config = gmailConfig(requestURL);
  const state = randomBytes(32).toString("base64url");
  await database.gmailOAuthState.create({
    data: {
      id: randomUUID(),
      stateHash: hashOAuthState(state),
      userId,
      redirectPath: sanitizeOAuthRedirectPath(returnTo),
      expiresAt: new Date(Date.now() + STATE_TTL_MS),
    },
  });

  const authorization = new URL(GMAIL_AUTH_ENDPOINT);
  authorization.searchParams.set("client_id", config.clientId);
  authorization.searchParams.set("redirect_uri", config.redirectURI);
  authorization.searchParams.set("response_type", "code");
  authorization.searchParams.set("scope", GMAIL_READONLY_SCOPE);
  authorization.searchParams.set("access_type", "offline");
  authorization.searchParams.set("prompt", "consent select_account");
  authorization.searchParams.set("include_granted_scopes", "false");
  authorization.searchParams.set("state", state);
  return authorization.toString();
}

export interface ConsumedGmailOAuthState {
  userId: string;
  redirectPath: string;
}

export async function consumeGmailOAuthState(state: string): Promise<ConsumedGmailOAuthState> {
  const stateHash = hashOAuthState(state);
  const stored = await database.gmailOAuthState.findUnique({ where: { stateHash } });
  if (!stored || stored.expiresAt.getTime() <= Date.now()) throw new Error("État OAuth Gmail expiré ou invalide.");

  const deleted = await database.gmailOAuthState.deleteMany({
    where: { id: stored.id, stateHash, expiresAt: { gt: new Date() } },
  });
  if (deleted.count !== 1) throw new Error("État OAuth Gmail déjà utilisé.");
  return { userId: stored.userId, redirectPath: sanitizeOAuthRedirectPath(stored.redirectPath) };
}

export interface GmailOAuthTokens {
  access_token: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
}

export async function exchangeGmailAuthorizationCode(code: string, requestURL: string, fetcher: typeof fetch = fetch): Promise<GmailOAuthTokens> {
  const config = gmailConfig(requestURL);
  const response = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectURI,
      grant_type: "authorization_code",
    }),
  });
  if (!response.ok) throw Object.assign(new Error("Google n'a pas accepté le consentement Gmail."), { status: response.status });
  const payload = (await response.json()) as Partial<GmailOAuthTokens>;
  if (typeof payload.access_token !== "string" || !payload.access_token) throw new Error("Réponse Google Gmail incomplète.");
  return payload as GmailOAuthTokens;
}
