import { bindLogContext, logEvent, logRef, observe, setLogContext, withRouteLog } from "@/lib/server-log";
import { createGmailApi } from "@/lib/gmail/api";
import { consumeGmailOAuthState, exchangeGmailAuthorizationCode } from "@/lib/gmail/oauth";
import { saveGmailConnection } from "@/lib/gmail/connections";
import { synchronizeMailboxMercurial } from "@/lib/imports/gmail";
import { GMAIL_REVOKE_ENDPOINT, gmailConfig } from "@/lib/gmail/config";
import { after, NextResponse } from "next/server";

export const runtime = "nodejs";
// `after()` awaits the historical import inside this function's lifetime, so the
// duration and the sync budget have to stay aligned.
export const maxDuration = 300;

function resultRedirect(request: Request, path: string, result: "connected" | "error"): Response {
  // The standalone server's request URL contains its internal host behind Caddy.
  const destination = new URL(path, process.env.MERCURIAL_URL ?? request.url);
  destination.searchParams.set("mailbox", result);
  return NextResponse.redirect(destination);
}

export const GET = withRouteLog("gmail.callback", async function GET(request: Request): Promise<Response> {
  const requestURL = new URL(request.url);
  const state = requestURL.searchParams.get("state");
  const code = requestURL.searchParams.get("code");
  let redirectPath = "/";
  let transientAccessToken: string | undefined;

  try {
    if (!state || !code || requestURL.searchParams.get("error")) throw new Error("Consentement Gmail annulé.");
    const consumed = await observe("gmail.callback", { stage: "oauth_state" }, () => consumeGmailOAuthState(state));
    setLogContext({ actorRef: logRef(consumed.userId) });
    redirectPath = consumed.redirectPath;
    const tokens = await observe("gmail.callback", { stage: "token_exchange" }, () => exchangeGmailAuthorizationCode(code, request.url));
    transientAccessToken = tokens.access_token;
    const profile = await observe("gmail.callback", { stage: "profile" }, () => createGmailApi().getProfile(tokens.access_token));
    const connection = await observe("gmail.callback", { stage: "connection" }, () => saveGmailConnection(consumed.userId, profile, tokens));
    setLogContext({ connectionRef: logRef(connection.id) });
    // `after` awaits a returned promise. Dropping it let Next.js end the request
    // before the historical import had run at all; the bounded continuation keeps
    // the callback inside the function's runtime budget and the durable queue lets
    // the cron finish whatever this call cannot.
    after(bindLogContext(() => synchronizeMailboxMercurial(connection.id, consumed.userId, {resumeSuspended:true}).catch((error) => {
      logEvent("gmail.sync", { outcome: "failed", stage: "initial_sync", error });
    })));
    logEvent("gmail.callback", { outcome: "success", stage: "connection" });
    return resultRedirect(request, redirectPath, "connected");
  } catch (error) {
    logEvent("gmail.callback", { outcome: "failed", error });
    // A token obtained for a rejected account or scope is revoked best-effort;
    // no token or Google error is placed in the redirect URL.
    if (transientAccessToken) {
      try {
        const config = gmailConfig(request.url);
        const response = await fetch(GMAIL_REVOKE_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ token: transientAccessToken, client_id: config.clientId }),
        });
        logEvent("gmail.revoke", { outcome: response.ok ? "success" : "failed", stage: "connection", status: response.status });
      } catch (error) {
        logEvent("gmail.revoke", { outcome: "failed", error });
        // The connection was not persisted, so there is no local credential to clear.
      }
    }
    return resultRedirect(request, redirectPath, "error");
  }
});
