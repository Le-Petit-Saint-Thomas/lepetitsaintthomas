import { getSession, type Session } from "@lpst/mercurial-auth/server";
import { logEvent, logRef, setLogContext } from "./server-log";

export type ApiAuthResult =
  | { session: Session; response?: never }
  | { session?: never; response: Response };

export async function requireApiSession(): Promise<ApiAuthResult> {
  const session = await getSession(undefined, (error) => {
    logEvent("authorization.denied", { outcome: "failed", stage: "authorization", error });
  });
  if (session) {
    setLogContext({ actorRef: logRef(session.user.id) });
    return { session };
  }
  logEvent("authorization.denied", { outcome: "denied", stage: "authorization", reason: "unauthenticated", status: 401 });

  return {
    response: Response.json(
      { error: "Authentification requise." },
      {
        status: 401,
        headers: { "Cache-Control": "no-store" },
      }
    ),
  };
}
