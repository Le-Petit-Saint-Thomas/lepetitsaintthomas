import { ZodError } from "zod";
import type { AccessContext } from "../contracts";
import { requireApiSession } from "../auth-api";
import { logEvent, requestId, withRouteLog } from "../server-log";
import { accessContextForUser, V2AccessError, V2ConflictError } from "./data";

/** Messages in this class are intentionally public; never wrap an upstream error. */
export class V2HttpError extends Error {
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
export async function authenticatedV2(
  request: Request,
  handler: (context: AccessContext) => Promise<Response>,
): Promise<Response> {
  return privateResponse(await withRouteLog("v2.api", async () => {
    try {
      const authorization = await requireApiSession();
      if (authorization.response) return privateResponse(authorization.response);
      const origin = request.headers.get("origin");
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && origin && origin !== new URL(request.url).origin) {
        throw new V2HttpError(403, "Origine non autorisée.", "origin_denied");
      }
      const context = await accessContextForUser(authorization.session.user.id);
      return privateResponse(await handler(context));
    } catch (error) {
      let failure: V2HttpError;
      if (error instanceof V2HttpError) failure = error;
      else if (error instanceof V2AccessError) failure = new V2HttpError(403, "Accès non autorisé.", "access_denied");
      else if (error instanceof V2ConflictError) failure = new V2HttpError(409, "Cet inventaire a été modifié. Rechargez-le avant de réappliquer votre saisie.", "revision_conflict");
      else if (error instanceof ZodError || error instanceof SyntaxError) failure = new V2HttpError(400, "Les données envoyées ne sont pas valides.", "invalid_input");
      else {
        logEvent("http.request", { outcome: "failed", error });
        failure = new V2HttpError(500, "L’opération n’a pas pu être terminée. Réessayez.", "internal_error");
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
