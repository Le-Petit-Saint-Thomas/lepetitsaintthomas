import { ZodError } from "zod";
import type { AccessContext } from "../contracts";
import { requireApiSession } from "../auth-api";
import { logEvent, requestId, withRouteLog } from "../server-log";
import { accessContextForUser, MercurialAccessError, MercurialConflictError } from "./data";

/** Messages in this class are intentionally public; never wrap an upstream error. */
export class MercurialHttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
    readonly lineIds?: string[],
  ) { super(message); }
}

function privateResponse(response: Response): Response {
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

/** Client input is never a source of user or establishment identity. */
export async function authenticatedMercurial(
  request: Request,
  handler: (context: AccessContext) => Promise<Response>,
): Promise<Response> {
  return privateResponse(await withRouteLog("mercurial.api", async () => {
    try {
      const authorization = await requireApiSession();
      if (authorization.response) return privateResponse(authorization.response);
      const origin = request.headers.get("origin");
      // Standalone Next sees an internal URL behind Caddy; only server configuration defines the public origin.
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && origin
        && origin !== new URL(process.env.MERCURIAL_URL ?? request.url).origin) {
        throw new MercurialHttpError(403, "Origine non autorisée.", "origin_denied");
      }
      const context = await accessContextForUser(authorization.session.user.id);
      return privateResponse(await handler(context));
    } catch (error) {
      let failure: MercurialHttpError;
      if (error instanceof MercurialHttpError) failure = error;
      else if (error instanceof MercurialAccessError) failure = new MercurialHttpError(403, "Accès non autorisé.", "access_denied");
      else if (error instanceof MercurialConflictError) failure = new MercurialHttpError(409, "Cet inventaire a été modifié. Rechargez-le avant de réappliquer votre saisie.", "revision_conflict");
      else if (error instanceof ZodError || error instanceof SyntaxError) failure = new MercurialHttpError(400, "Les données envoyées ne sont pas valides.", "invalid_input");
      else {
        logEvent("http.request", { outcome: "failed", error });
        failure = new MercurialHttpError(500, "L’opération n’a pas pu être terminée. Réessayez.", "internal_error");
      }
      return privateResponse(Response.json({
        error: failure.message,
        requestId: requestId(),
        ...(failure.code ? { code: failure.code } : {}),
        ...(failure.lineIds ? { lineIds: failure.lineIds } : {}),
      }, { status: failure.status }));
    }
  })());
}
