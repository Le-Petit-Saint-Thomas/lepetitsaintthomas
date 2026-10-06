import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  requests: [] as string[],
}));
vi.mock("@lpst/mercurial-auth/server", async () => ({
  getSession: mocks.session,
  withAuthDeadline: (
    await import("../../../../../libs/mercurial/auth/deadline")
  ).withAuthDeadline,
  isTrustedAuthMutation: (request: Request) =>
    request.method === "POST" &&
    request.headers.get("origin") === "https://mercurial.example.test" &&
    request.headers.get("sec-fetch-site") !== "cross-site",
  clearGoogleCookies: (response: Response) => {
    for (const name of [
      "__Host-mercurial.google_session",
      "__Host-mercurial.google_state",
    ]) {
      response.headers.append(
        "Set-Cookie",
        `${name}=; Secure; HttpOnly; Path=/; Max-Age=0`,
      );
    }
    return response;
  },
  googleAuthHandler: async (request: Request) => {
    mocks.requests.push(request.url);
    if (request.method === "GET") return Response.json({ upstream: true });
    return Response.json({ accepted: "google" });
  },
  localAuthHandler: async (request: Request) => {
    mocks.requests.push(request.url);
    if (request.method === "GET") return Response.json({ upstream: true });
    if (new URL(request.url).pathname.endsWith("/sign-out")) {
      const headers = new Headers();
      headers.append(
        "Set-Cookie",
        "__Secure-better-auth.session_token=; Secure; HttpOnly; Path=/; Max-Age=0",
      );
      headers.append(
        "Set-Cookie",
        "__Secure-better-auth.session_data=; Secure; HttpOnly; Path=/; Max-Age=0",
      );
      return Response.json({ success: true }, { headers });
    }
    return Response.json({ accepted: (await request.json()).provider });
  },
}));

import { GET, POST } from "./[...path]/route";

function request(path: string, body?: unknown) {
  const input = new NextRequest(
    `https://mercurial.example.test/api/auth/${path}`,
    body === undefined
      ? undefined
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://mercurial.example.test",
          },
          body: JSON.stringify(body),
        },
  );
  return {
    input,
    context: { params: Promise.resolve({ path: path.split("/") }) },
  };
}

let logs: string[];
beforeEach(() => {
  logs = [];
  mocks.requests.length = 0;
  mocks.session.mockResolvedValue(null);
  for (const method of ["info", "warn", "error"] as const)
    vi.spyOn(console, method).mockImplementation((line) =>
      logs.push(String(line)),
    );
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("Mercurial auth routes limited to browser Google sign-in", () => {
  test("la santé locale ne dépend pas de Neon et retourne 200", async () => {
    const { input, context } = request("ok");
    const result = await GET(input, context);
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ ok: true });
    expect(mocks.requests).toEqual([]);
  });

  test.each([
    "sign-in/email",
    "sign-up/email",
    "sign-in/anonymous",
    "sign-in/email-otp",
    "link-social",
    "unlink-account",
    "delete-user",
    "update-user",
    "change-password",
  ])("refuse %s sans transmettre de credentials", async (path) => {
    const { input, context } = request(path, {
      email: "PRIVATE_EMAIL",
      password: "PRIVATE_PASSWORD",
    });
    const result = await POST(input, context);
    expect(result.status).toBe(403);
    expect(result.headers.get("X-Request-Id")).toBeTruthy();
    expect(mocks.requests).toEqual([]);
    expect(logs.join("\n")).not.toContain("PRIVATE_");
  });

  test("ne transmet que le fournisseur Google", async () => {
    const allowed = request("sign-in/social", {
      provider: "google",
      callbackURL: "/",
    });
    expect(await (await POST(allowed.input, allowed.context)).json()).toEqual({
      accepted: "google",
    });
    const refused = request("sign-in/social", {
      provider: "github",
      callbackURL: "/",
    });
    expect((await POST(refused.input, refused.context)).status).toBe(403);
    expect(mocks.requests).toHaveLength(1);
  });

  test("le callback canonique reste autorisé lorsque Next utilise son URL interne", async () => {
    const input = new NextRequest(
      "https://0.0.0.0:3000/api/auth/sign-in/social",
      {
        method: "POST",
        headers: {
          Origin: "https://mercurial.example.test",
          Host: "mercurial.example.test",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          provider: "google",
          callbackURL: "https://mercurial.example.test/?view=inventory",
        }),
      },
    );
    expect(
      (
        await POST(input, {
          params: Promise.resolve({ path: ["sign-in", "social"] }),
        })
      ).status,
    ).toBe(200);
    expect(mocks.requests).toHaveLength(1);
  });

  test.each([
    "https://outside.example.test/",
    "//outside.example.test/",
    "/\\outside.example.test/",
  ])("refuse un callback Google externe: %s", async (callbackURL) => {
    const { input, context } = request("sign-in/social", {
      provider: "google",
      callbackURL,
    });
    expect((await POST(input, context)).status).toBe(403);
    expect(mocks.requests).toEqual([]);
  });

  test("refuse un jeton Google fourni par le navigateur au lieu du parcours OAuth lié", async () => {
    const { input, context } = request("sign-in/social", {
      provider: "google",
      idToken: { token: "PRIVATE_TOKEN" },
    });
    expect((await POST(input, context)).status).toBe(403);
    expect(mocks.requests).toEqual([]);
    expect(logs.join("\n")).not.toContain("PRIVATE_TOKEN");
  });

  test("le client reçoit l’identité locale autorisée et jamais l’identité distante brute", async () => {
    mocks.session.mockResolvedValueOnce({
      user: { id: "local-user" },
      session: { userId: "local-user" },
    });
    const { input, context } = request("get-session");
    const result = await GET(input, context);
    expect(await result.json()).toEqual({
      user: { id: "local-user" },
      session: { userId: "local-user" },
    });
    expect(result.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.requests).toEqual([]);
  });

  test("une session non autorisée reste anonyme pour le client", async () => {
    const { input, context } = request("get-session");
    expect(await (await GET(input, context)).json()).toBeNull();
    expect(mocks.requests).toEqual([]);
  });

  test("la déconnexion conserve toutes les suppressions de cookies du SDK", async () => {
    const { input, context } = request("sign-out", {});
    const result = await POST(input, context);
    expect(result.status).toBe(200);
    expect(result.headers.getSetCookie()).toEqual(
      expect.arrayContaining([
        expect.stringContaining("__Secure-better-auth.session_token=;"),
        expect.stringContaining("__Secure-better-auth.session_data=;"),
        expect.stringContaining("__Host-mercurial.google_session=;"),
        expect.stringContaining("__Host-mercurial.google_state=;"),
      ]),
    );
  });

  test("une déconnexion étrangère ne peut pas effacer la preuve Google", async () => {
    const { input, context } = request("sign-out", {});
    input.headers.set("origin", "https://outside.example.test");
    const result = await POST(input, context);
    expect(result.status).toBe(403);
    expect(result.headers.getSetCookie()).toEqual([]);
    expect(mocks.requests).toEqual([]);
  });

  test("limite le corps public Google avant le parcours OAuth", async () => {
    const { input, context } = request("sign-in/social", {
      provider: "google",
      callbackURL: `/${"a".repeat(5000)}`,
    });
    const result = await POST(input, context);
    expect(result.status).toBe(400);
    expect(mocks.requests).toEqual([]);
  });

  test("annule un corps Google bloqué sous l’échéance partagée", async () => {
    vi.useFakeTimers();
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const cancel = vi.fn();
    const input = new NextRequest(
      "https://mercurial.example.test/api/auth/sign-in/social",
      {
        method: "POST",
        headers: {
          Origin: "https://mercurial.example.test",
          "Content-Type": "application/json",
        },
        body: new ReadableStream({
          start: (stream) => {
            controller = stream;
            stream.enqueue(new TextEncoder().encode('{"provider":'));
          },
          cancel,
        }),
        duplex: "half",
      } as ConstructorParameters<typeof NextRequest>[1],
    );
    let completed = false;
    const pending = POST(input, {
      params: Promise.resolve({ path: ["sign-in", "social"] }),
    }).then((response) => {
      completed = true;
      return response;
    });
    try {
      await vi.advanceTimersByTimeAsync(5_000);
      expect(completed).toBe(true);
      expect((await pending).status).toBe(503);
      expect(cancel).toHaveBeenCalledOnce();
      expect(mocks.requests).toEqual([]);
    } finally {
      if (!completed) {
        controller.close();
        await pending;
      }
      vi.useRealTimers();
    }
  });
});
