import { logEvent, requestId, withRouteLog } from "@/lib/server-log";
import {
  clearGoogleCookies,
  getSession,
  googleAuthHandler,
  isTrustedAuthMutation,
  managedAuthHandler,
  withAuthDeadline,
  type AuthDeadline,
} from "@lpst/mercurial-auth/server";
import type { NextRequest } from "next/server";

type Context = { params: Promise<{ path: string[] }> };

function denied() {
  return Response.json({ error: "Accès refusé." }, { status: 403 });
}

function sameOriginCallback(value: unknown, requestURL: string): boolean {
  if (value === undefined) return true;
  if (
    typeof value !== "string" ||
    !value.trim() ||
    /[\\\u0000-\u0020]/.test(value)
  )
    return false;
  try {
    return new URL(value, requestURL).origin === new URL(requestURL).origin;
  } catch {
    return false;
  }
}

async function googleRequestBody(
  request: Request,
  deadline: AuthDeadline,
): Promise<Record<string, unknown>> {
  if (!request.body) throw new SyntaxError("Missing Google sign-in body.");
  return deadline.run(async (signal) => {
    const reader = request.body!.getReader();
    const cancel = () => {
      void reader.cancel().catch(() => {});
    };
    signal.addEventListener("abort", cancel, { once: true });
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      signal.throwIfAborted();
      while (true) {
        const { done, value } = await reader.read();
        signal.throwIfAborted();
        if (done) break;
        size += value.byteLength;
        if (size > 4096) {
          cancel();
          throw new RangeError("Google sign-in body is too large.");
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return JSON.parse(
        new TextDecoder("utf-8", { fatal: true }).decode(bytes),
      ) as Record<string, unknown>;
    } finally {
      signal.removeEventListener("abort", cancel);
      reader.releaseLock();
    }
  });
}

export const GET = withRouteLog(
  "auth",
  async (request: NextRequest, context: Context) => {
    const path = (await context.params).path.join("/");
    if (path === "ok") return Response.json({ ok: true });
    if (path === "get-session") {
      const session = await getSession(request.headers, (error) => {
        logEvent("authorization.denied", {
          outcome: "failed",
          route: "auth",
          stage: "authorization",
          error,
        });
      });
      return Response.json(session);
    }
    if (path === "callback/google") {
      const response = await googleAuthHandler(request, undefined, (error) => {
        logEvent("authorization.denied", {
          outcome: "failed",
          route: "auth",
          stage: "authorization",
          error,
        });
      });
      return response.status === 503
        ? Response.json(
            {
              error:
                "Connexion temporairement indisponible. Réessayez ou communiquez cette référence à l’assistance.",
              requestId: requestId(),
            },
            { status: 503, headers: response.headers },
          )
        : response;
    }
    return denied();
  },
);

export const POST = withRouteLog(
  "auth",
  async (request: NextRequest, context: Context) => {
    if (!isTrustedAuthMutation(request)) return denied();
    const path = (await context.params).path.join("/");
    if (path === "sign-out") {
      try {
        return clearGoogleCookies(
          await managedAuthHandler(request, path.split("/")),
        );
      } catch (error) {
        logEvent("authorization.denied", {
          outcome: "failed",
          route: "auth",
          stage: "authorization",
          error,
        });
        return clearGoogleCookies(
          Response.json(
            {
              error: "Déconnexion temporairement indisponible.",
              requestId: requestId(),
            },
            { status: 503 },
          ),
        );
      }
    }
    if (path !== "sign-in/social") return denied();
    return withAuthDeadline(request, async (deadline) => {
      let body: Record<string, unknown>;
      try {
        body = await googleRequestBody(request, deadline);
      } catch (error) {
        deadline.signal.throwIfAborted();
        if (
          error instanceof SyntaxError ||
          error instanceof RangeError ||
          error instanceof TypeError
        ) {
          return Response.json({ error: "Requête invalide." }, { status: 400 });
        }
        throw error;
      }
      if (!body || typeof body !== "object" || body.provider !== "google")
        return denied();
      if (
        Object.keys(body).some(
          (field) =>
            ![
              "provider",
              "callbackURL",
              "newUserCallbackURL",
              "errorCallbackURL",
            ].includes(field),
        )
      )
        return denied();
      for (const field of [
        "callbackURL",
        "newUserCallbackURL",
        "errorCallbackURL",
      ] as const) {
        if (!sameOriginCallback(body[field], request.headers.get("origin")!))
          return denied();
      }
      return googleAuthHandler(request, body.callbackURL, undefined, deadline);
    });
  },
);
