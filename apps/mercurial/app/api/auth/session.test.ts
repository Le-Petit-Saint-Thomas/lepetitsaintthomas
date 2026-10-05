import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";
import {
  GOOGLE_SESSION_PROOF_COOKIE,
  issueGoogleSessionProof,
} from "../../../../../libs/mercurial/auth/google-proof";

const state = vi.hoisted(() => ({
  records: [] as any[],
  databaseFailure: undefined as unknown,
  transactionDelay: undefined as Promise<void> | undefined,
}));
// pnpm links the guard to the auth package, not the application. Mock that
// exact package boundary while keeping the real Neon SDK transport in the test.
vi.mock(
  "../../../../../libs/mercurial/auth/node_modules/server-only/index.js",
  () => ({}),
);
vi.mock("next/headers", () => ({
  headers: async () => {
    throw new Error("No implicit request context");
  },
  cookies: async () => {
    throw new Error("No implicit cookie context");
  },
}));
vi.mock("@lpst/mercurial-database", () => ({
  database: {
    $transaction: async (work: (tx: any) => Promise<unknown>) => {
      if (state.databaseFailure) throw state.databaseFailure;
      if (state.transactionDelay) await state.transactionDelay;
      const local = {
        id: "local-user",
        name: "Nom local",
        email: "employe@lepetitsaintthomas.com",
        emailVerified: true,
        image: null,
        createdAt: new Date("2026-01-01"),
        updatedAt: new Date("2026-01-01"),
      };
      return work({
        $executeRaw: async () => 1,
        user: {
          findUnique: async ({ where }: any) =>
            where.id === local.id ? local : null,
          findMany: async () => [local],
        },
        account: {
          findUnique: async ({ where }: any) =>
            state.records.find((row) => row.id === where.id) ?? null,
          findMany: async ({ where }: any) =>
            state.records.filter(
              (row) =>
                row.userId === where.userId &&
                row.providerId === where.providerId,
            ),
          create: async ({ data }: any) => {
            state.records.push(data);
            return data;
          },
        },
      });
    },
  },
}));

let server: typeof import("../../../../../libs/mercurial/auth/server");
let appProxy: typeof import("../../../proxy");
let routes: typeof import("./[...path]/route");
const proofConfig = {
  secret: "synthetic-cookie-secret-at-least-thirty-two-characters",
  origin: "https://mercurial.example.test",
  issuer: "https://synthetic.neonauth.example/neondb/auth",
};
const requestHeaders = () => {
  const managed = managedSession();
  const proof = issueGoogleSessionProof(
    {
      userId: managed.user.id,
      sessionId: managed.session.id,
      sessionToken: managed.session.token,
      googleSubject: "google-subject",
      email: managed.user.email,
      expiresAt: new Date(managed.session.expiresAt),
    },
    proofConfig,
  );
  return new Headers({
    cookie: `__Secure-neon-auth.session_token=synthetic-token; unrelated=private-other-cookie; ${GOOGLE_SESSION_PROOF_COOKIE}=${proof}`,
    origin: "https://mercurial.example.test",
  });
};
const managedSession = () => ({
  user: {
    id: "managed-user",
    name: "Nom Neon",
    email: "employe@lepetitsaintthomas.com",
    emailVerified: true,
    image: null,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
  session: {
    id: "managed-session",
    token: "synthetic-managed-token",
    userId: "managed-user",
    expiresAt: "2035-01-01T00:00:00Z",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ipAddress: null,
    userAgent: null,
  },
});

let paths: string[];
let outgoingCookies: string[];
let sessionBody: unknown;
let providerBody: unknown;
let logs: string[];
let releaseStalls: (() => void)[];
let drainingStalls: boolean;

function stalledResponse(signal?: AbortSignal | null) {
  if (drainingStalls) return Promise.resolve(Response.json(null));
  return new Promise<Response>((resolve, reject) => {
    releaseStalls.push(() => resolve(Response.json(null)));
    signal?.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
}

beforeAll(async () => {
  vi.stubEnv(
    "NEON_AUTH_BASE_URL",
    "https://synthetic.neonauth.example/neondb/auth",
  );
  vi.stubEnv(
    "NEON_AUTH_COOKIE_SECRET",
    "synthetic-cookie-secret-at-least-thirty-two-characters",
  );
  vi.stubEnv("MERCURIAL_URL", "https://mercurial.example.test");
  vi.stubEnv("GOOGLE_CLIENT_ID", "synthetic-google-client");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "synthetic-google-secret");
  vi.stubEnv("AUTH_ALLOWED_DOMAIN", "lepetitsaintthomas.com");
  server = await import("../../../../../libs/mercurial/auth/server");
  appProxy = await import("../../../proxy");
  routes = await import("./[...path]/route");
});
beforeEach(() => {
  paths = [];
  outgoingCookies = [];
  logs = [];
  releaseStalls = [];
  drainingStalls = false;
  sessionBody = managedSession();
  providerBody = [
    {
      id: "managed-google-account",
      accountId: "google-subject",
      providerId: "google",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      scopes: ["openid", "email", "profile"],
    },
  ];
  state.records = [
    {
      id: "legacy-google-account",
      accountId: "google-subject",
      providerId: "google",
      userId: "local-user",
    },
  ];
  state.databaseFailure = undefined;
  state.transactionDelay = undefined;
  vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
    const path = new URL(url).pathname.split("/").at(-1)!;
    paths.push(path);
    outgoingCookies.push(new Headers(options.headers).get("cookie") ?? "");
    if (path === "get-session") return Response.json(sessionBody);
    if (path === "list-accounts") return Response.json(providerBody);
    throw new Error("Unexpected synthetic auth request");
  });
  for (const method of ["info", "warn", "error"] as const)
    vi.spyOn(console, method).mockImplementation((line) =>
      logs.push(String(line)),
    );
});
afterEach(async () => {
  // Real SDK requests intentionally outlive a response deadline. Let their
  // synthetic transport settle so each test releases its capacity slots.
  drainingStalls = true;
  for (const release of releaseStalls) release();
  if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
afterAll(() => vi.unstubAllEnvs());

describe("lecture de session par le SDK Neon réel", () => {
  test("un visiteur anonyme ou un ancien cookie Better Auth ne contacte aucun fournisseur", async () => {
    expect(await server.getSession(new Headers())).toBeNull();
    expect(
      await server.getSession(
        new Headers({ cookie: "better-auth.session_token=synthetic-legacy" }),
      ),
    ).toBeNull();
    expect(paths).toEqual([]);
  });

  test("une session OTP directe reste refusée même lorsque le compte possède un lien Google", async () => {
    const directManagedCookie = new Headers({
      cookie: "__Secure-neon-auth.session_token=synthetic-token",
      origin: "https://mercurial.example.test",
    });
    expect(await server.getSession(directManagedCookie)).toBeNull();
    expect(state.records).toHaveLength(1);
  });

  test("une preuve Google falsifiée ne peut pas promouvoir une session OTP", async () => {
    const directManagedCookie = new Headers({
      cookie:
        "__Secure-neon-auth.session_token=synthetic-token; __Host-mercurial.google_session=falsified-proof",
      origin: "https://mercurial.example.test",
    });
    expect(await server.getSession(directManagedCookie)).toBeNull();
    expect(state.records).toHaveLength(1);
  });

  test("mappe la session Neon sur les deux identifiants locaux et revalide la preuve Google", async () => {
    const first = await server.getSession(requestHeaders());
    const second = await server.getSession(requestHeaders());
    expect(first?.user.id).toBe("local-user");
    expect(first?.session.userId).toBe("local-user");
    expect(first?.session.expiresAt).toBeInstanceOf(Date);
    expect(first?.session.createdAt).toBeInstanceOf(Date);
    expect(first?.user.name).toBe("Nom local");
    expect(second?.user.id).toBe("local-user");
    expect(paths).toEqual([
      "get-session",
      "list-accounts",
      "get-session",
      "list-accounts",
    ]);
    expect(
      outgoingCookies.every((cookies) => !cookies.includes("unrelated=")),
    ).toBe(true);
    expect(
      state.records.filter((row) => row.providerId === "neon-auth"),
    ).toHaveLength(1);
  });

  test.each([{ emailVerified: false }, { email: "employe@example.test" }])(
    "refuse une session authentifiée mais non autorisée: %j",
    async (change) => {
      const session = managedSession();
      session.user = { ...session.user, ...change };
      sessionBody = session;
      expect(await server.getSession(requestHeaders())).toBeNull();
      expect(state.records).toHaveLength(1);
    },
  );

  test("refuse les méthodes autres que Google même si Neon les a activées", async () => {
    providerBody = [{ providerId: "credential", accountId: "managed-user" }];
    expect(await server.getSession(requestHeaders())).toBeNull();
    expect(state.records).toHaveLength(1);
  });

  test("refuse un compte Google également lié à un mot de passe", async () => {
    providerBody = [
      ...(providerBody as object[]),
      { providerId: "credential", accountId: "managed-user" },
    ];
    expect(await server.getSession(requestHeaders())).toBeNull();
    expect(state.records).toHaveLength(1);
  });

  test("le middleware n’absorbe pas le corps d’une mutation de l’application", async () => {
    const request = new Request(
      "https://mercurial.example.test/api/mercurial/inventories",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": "29",
          Origin: "https://mercurial.example.test",
        },
        body: JSON.stringify({ syntheticMutation: true }),
      },
    );
    await server.managedAuthMiddleware(request);
    expect(await request.json()).toEqual({ syntheticMutation: true });
    expect(paths).toEqual([]);
  });

  test("ne réutilise pas la preuve de profil du cache signé pour autoriser un utilisateur", async () => {
    const incoming = requestHeaders();
    incoming.append(
      "cookie",
      "__Secure-neon-auth.local.session_data=synthetic-stale-cache",
    );
    expect((await server.getSession(incoming))?.user.id).toBe("local-user");
    expect(
      outgoingCookies.every((cookies) => !cookies.includes("session_data=")),
    ).toBe(true);
  });

  test("refuse une session expirée ou liée à un autre utilisateur avant la liaison locale", async () => {
    sessionBody = {
      ...managedSession(),
      session: {
        ...managedSession().session,
        expiresAt: "2000-01-01T00:00:00Z",
      },
    };
    expect(await server.getSession(requestHeaders())).toBeNull();
    sessionBody = {
      ...managedSession(),
      session: { ...managedSession().session, userId: "other-user" },
    };
    expect(await server.getSession(requestHeaders())).toBeNull();
    expect(paths).toEqual(["get-session", "get-session"]);
  });

  test("un échec réseau ferme l’accès et ne produit pas de métadonnées brutes", async () => {
    const reported: unknown[] = [];
    vi.stubGlobal("fetch", async () => {
      throw new Error("PRIVATE_REMOTE_SECRET", {
        cause: Object.assign(new Error("PRIVATE_DNS"), { code: "ENOTFOUND" }),
      });
    });
    expect(
      await server.getSession(requestHeaders(), (error) =>
        reported.push(error),
      ),
    ).toBeNull();
    expect(reported).toHaveLength(1);
    expect(logs.join("\n")).not.toContain("PRIVATE_");
  });

  test("un échec de liaison DB ferme l’accès et garde le diagnostic pour le journal corrélé", async () => {
    const reported: unknown[] = [];
    state.databaseFailure = Object.assign(new Error("PRIVATE_DATABASE_URL"), {
      code: "P1001",
    });
    expect(
      await server.getSession(requestHeaders(), (error) =>
        reported.push(error),
      ),
    ).toBeNull();
    expect(reported[0]).toMatchObject({ code: "P1001" });
    expect(logs.join("\n")).not.toContain("PRIVATE_");
  });

  test("démarre un parcours Google lié au navigateur sans transmettre sa session Neon existante", async () => {
    const { NextRequest } = await import("next/server");
    const response = await routes.POST(
      new NextRequest(
        "https://mercurial.example.test/api/auth/sign-in/social",
        {
          method: "POST",
          headers: {
            ...Object.fromEntries(requestHeaders()),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ provider: "google", callbackURL: "/" }),
        },
      ),
      { params: Promise.resolve({ path: ["sign-in", "social"] }) },
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    const authorization = new URL(body.url);
    expect(body.redirect).toBe(true);
    expect(authorization.origin).toBe("https://accounts.google.com");
    expect(authorization.searchParams.get("redirect_uri")).toBe(
      "https://mercurial.example.test/api/auth/callback/google",
    );
    expect(response.headers.getSetCookie()).toEqual([
      expect.stringContaining("__Host-mercurial.google_state="),
    ]);
    expect(paths).toEqual([]);
  });

  test("refuse de démarrer Google depuis une autre origine", async () => {
    const response = await server.googleAuthHandler(
      new Request("https://mercurial.example.test/api/auth/sign-in/social", {
        method: "POST",
        headers: { Origin: "https://outside.example.test" },
      }),
      "/",
    );
    expect(response.status).toBe(403);
    expect(response.headers.getSetCookie()).toEqual([]);
    expect(paths).toEqual([]);
  });

  test("la déconnexion réelle conserve les deux suppressions HTTP-only du SDK", async () => {
    vi.stubGlobal("fetch", async (_url: string, options: RequestInit) => {
      expect(options.method).toBe("POST");
      const headers = new Headers();
      for (const name of [
        "__Secure-neon-auth.session_token",
        "__Secure-neon-auth.local.session_data",
      ]) {
        headers.append(
          "Set-Cookie",
          `${name}=; Secure; HttpOnly; Path=/; Max-Age=0`,
        );
      }
      return Response.json({ success: true }, { headers });
    });
    const { NextRequest } = await import("next/server");
    const response = await routes.POST(
      new NextRequest("https://mercurial.example.test/api/auth/sign-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: proofConfig.origin,
        },
        body: "{}",
      }),
      { params: Promise.resolve({ path: ["sign-out"] }) },
    );
    expect(response.status).toBe(200);
    expect(response.headers.getSetCookie()).toEqual(
      expect.arrayContaining([
        expect.stringContaining("__Secure-neon-auth.session_token=;"),
        expect.stringContaining("__Secure-neon-auth.local.session_data=;"),
      ]),
    );
    expect(
      response.headers
        .getSetCookie()
        .every(
          (cookie) =>
            cookie.includes("Max-Age=0") && cookie.includes("HttpOnly"),
        ),
    ).toBe(true);
  });

  test.each(["stalled", "oversized"])(
    "la déconnexion ignore et annule son corps inutile: %s",
    async (kind) => {
      const cancel = vi.fn();
      let calls = 0;
      vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
        calls++;
        expect(new URL(url).pathname).toBe("/neondb/auth/sign-out");
        expect(options.body).toBeUndefined();
        return Response.json({ success: true });
      });
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              kind === "oversized"
                ? "x".repeat(128 * 1024)
                : "PRIVATE_PARTIAL_BODY",
            ),
          );
        },
        cancel,
      });
      const request = new Request(
        "https://mercurial.example.test/api/auth/sign-out?private=PRIVATE_QUERY",
        {
          method: "POST",
          headers: {
            Origin: proofConfig.origin,
            Cookie: "__Secure-neon-auth.session_token=synthetic-token",
            "Content-Type": "application/json",
          },
          body: stream,
          duplex: "half",
        } as RequestInit,
      );
      const result = await server.managedAuthHandler(request, ["sign-out"]);
      expect(result.status).toBe(200);
      expect(cancel).toHaveBeenCalledOnce();
      expect(calls).toBe(1);
      expect(logs.join("\n")).not.toContain("PRIVATE_");
    },
    6500,
  );
});

const verifiedGoogle = () => ({
  idToken: "synthetic-verified-google-id-token",
  nonce: "synthetic-nonce",
  google: {
    subject: "google-subject",
    email: "employe@lepetitsaintthomas.com",
  },
  returnTo: "/",
});

async function googleCallbackRequest() {
  const begun = await server.googleAuthHandler(
    new Request(`${proofConfig.origin}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { Origin: proofConfig.origin },
    }),
    "/",
  );
  expect(begun.status).toBe(200);
  const authorization = new URL((await begun.json()).url);
  const callback = new URL("/api/auth/callback/google", proofConfig.origin);
  callback.searchParams.set("code", "PRIVATE_CODE");
  callback.searchParams.set("state", authorization.searchParams.get("state")!);
  const { NextRequest } = await import("next/server");
  return new NextRequest(callback, {
    headers: {
      cookie: begun.headers.getSetCookie()[0]!.split(";")[0]!,
      host: new URL(proofConfig.origin).host,
    },
  });
}

function socialResponse(
  body: unknown = {
    redirect: false,
    token: "synthetic-managed-token",
    user: managedSession().user,
  },
  status = 200,
) {
  return Response.json(body, {
    status,
    headers: {
      "Set-Cookie":
        "__Secure-neon-auth.session_token=new-signed-cookie; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800",
    },
  });
}

describe("preuve Google liée à la nouvelle session du SDK Neon réel", () => {
  function providerFetch(
    social: () => Promise<Response> | Response = socialResponse,
  ) {
    vi.stubGlobal("fetch", async (url: string, options: RequestInit) => {
      const pathname = new URL(url).pathname;
      paths.push(pathname);
      outgoingCookies.push(new Headers(options.headers).get("cookie") ?? "");
      if (pathname.endsWith("sign-in/social")) {
        expect(JSON.parse(String(options.body))).toEqual({
          provider: "google",
          idToken: {
            token: "synthetic-verified-google-id-token",
            nonce: "synthetic-nonce",
          },
        });
        return social();
      }
      if (pathname.endsWith("get-session")) {
        expect(new URL(url).searchParams.get("disableCookieCache")).toBe(
          "true",
        );
        return Response.json(sessionBody);
      }
      if (pathname.endsWith("list-accounts"))
        return Response.json(providerBody);
      throw new Error("Unexpected broker request");
    });
  }

  test("émet les cookies seulement après concordance de Google, Neon et de l’utilisateur local", async () => {
    providerFetch();
    const result = await server.withAuthDeadline(undefined, (deadline) =>
      server.establishGoogleSession(verifiedGoogle(), deadline),
    );
    expect(result.session.user.id).toBe("local-user");
    expect(result.cookies).toEqual(
      expect.arrayContaining([
        expect.stringContaining(
          "__Secure-neon-auth.session_token=new-signed-cookie;",
        ),
        expect.stringContaining("__Host-mercurial.google_session="),
      ]),
    );
    // The pinned SDK fetches session data once while privately minting its cache,
    // then the broker performs its own fresh session and account checks.
    expect(outgoingCookies).toEqual([
      "",
      ...Array(3).fill("__Secure-neon-auth.session_token=new-signed-cookie"),
    ]);
    expect(
      state.records.filter((row) => row.providerId === "neon-auth"),
    ).toHaveLength(1);
    const headers = new Headers({
      cookie: result.cookies.map((cookie) => cookie.split(";")[0]).join("; "),
    });
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(
        url.endsWith("list-accounts") ? providerBody : managedSession(),
      ),
    );
    expect((await server.getSession(headers))?.user.id).toBe("local-user");
    sessionBody = {
      ...managedSession(),
      session: {
        ...managedSession().session,
        id: "direct-otp-session",
        token: "direct-otp-token",
      },
    };
    vi.stubGlobal("fetch", async (url: string) =>
      Response.json(url.endsWith("list-accounts") ? providerBody : sessionBody),
    );
    expect(await server.getSession(headers)).toBeNull();
  });

  test.each([
    [
      "managed token",
      () => {
        sessionBody = {
          ...managedSession(),
          session: { ...managedSession().session, token: "another-token" },
        };
      },
    ],
    [
      "managed user",
      () => {
        sessionBody = {
          ...managedSession(),
          user: { ...managedSession().user, id: "another-user" },
          session: { ...managedSession().session, userId: "another-user" },
        };
      },
    ],
    [
      "Google subject",
      () => {
        providerBody = [
          { providerId: "google", accountId: "another-google-subject" },
        ];
      },
    ],
    [
      "verified email",
      () => {
        sessionBody = {
          ...managedSession(),
          user: {
            ...managedSession().user,
            email: "another@lepetitsaintthomas.com",
          },
        };
      },
    ],
  ])(
    "ne crée aucune liaison quand %s diverge du jeton Google vérifié",
    async (_name, change) => {
      change();
      providerFetch();
      await expect(
        server.withAuthDeadline(undefined, (deadline) =>
          server.establishGoogleSession(verifiedGoogle(), deadline),
        ),
      ).rejects.toThrow();
      expect(state.records).toHaveLength(1);
    },
  );

  test("un refus Neon après Set-Cookie n’émet aucune preuve ni liaison", async () => {
    providerFetch(() =>
      socialResponse(
        { message: "PRIVATE_REMOTE_ERROR", code: "INVALID_TOKEN" },
        400,
      ),
    );
    // The pinned SDK normalizes Better Auth's INVALID_TOKEN to bad_jwt/401.
    await expect(
      server.withAuthDeadline(undefined, (deadline) =>
        server.establishGoogleSession(verifiedGoogle(), deadline),
      ),
    ).rejects.toMatchObject({ status: 401, code: "bad_jwt" });
    expect(state.records).toHaveLength(1);
    expect(paths).toEqual([
      "/neondb/auth/sign-in/social",
      "/neondb/auth/get-session",
    ]);
    expect(logs.join("\n")).not.toContain("PRIVATE_REMOTE_ERROR");
  });

  test("un cookie tardif après l’échéance ne poursuit pas l’autorisation", async () => {
    vi.useFakeTimers();
    let finish!: (response: Response) => void;
    providerFetch(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    const pending = server.withAuthDeadline(undefined, (deadline) =>
      server.establishGoogleSession(verifiedGoogle(), deadline),
    );
    const failed = expect(pending).rejects.toMatchObject({
      name: "TimeoutError",
    });
    await vi.advanceTimersByTimeAsync(5_000);
    await failed;
    finish(socialResponse());
    await vi.advanceTimersByTimeAsync(0);
    // SDK cache minting may settle late, but the broker cannot emit a proof,
    // list accounts or bind a local user after the deadline.
    expect(paths).toEqual([
      "/neondb/auth/sign-in/social",
      "/neondb/auth/get-session",
    ]);
    expect(state.records).toHaveLength(1);
  });
});

describe("échéance locale avec le transport réel du SDK", () => {
  test("une lecture de session bloquée ferme l’accès et ne poursuit pas une liaison tardive", async () => {
    vi.useFakeTimers();
    let finish!: (response: Response) => void;
    const reported: unknown[] = [];
    vi.stubGlobal("fetch", (_url: string, options: RequestInit) => {
      paths.push("get-session");
      // 0.5.0-beta discards fetchOptions.signal in createAuthServer.
      expect(options.signal).toBeUndefined();
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    });
    let completed = false;
    const pending = server
      .getSession(requestHeaders(), (error) => reported.push(error))
      .then((value) => {
        completed = true;
        return value;
      });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(completed).toBe(true);
    expect(await pending).toBeNull();
    expect(reported).toEqual([
      expect.objectContaining({ name: "TimeoutError", code: "ETIMEDOUT" }),
    ]);
    finish(Response.json(managedSession()));
    await vi.advanceTimersByTimeAsync(0);
    expect(paths).toEqual(["get-session"]);
    expect(state.records).toHaveLength(1);
    expect(logs.join("\n")).not.toContain("synthetic-token");
  });

  test("la session et la preuve Google partagent cinq secondes, sans recommencer le délai", async () => {
    vi.useFakeTimers();
    let finish!: (response: Response) => void;
    const reported: unknown[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      const path = new URL(url).pathname.split("/").at(-1)!;
      paths.push(path);
      if (path === "get-session")
        return new Promise<Response>((resolve) =>
          setTimeout(() => resolve(Response.json(managedSession())), 4_000),
        );
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    });
    let completed = false;
    const pending = server
      .getSession(requestHeaders(), (error) => reported.push(error))
      .then((value) => {
        completed = true;
        return value;
      });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(completed).toBe(false);
    expect(paths).toEqual(["get-session", "list-accounts"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(completed).toBe(true);
    expect(await pending).toBeNull();
    expect(reported).toEqual([
      expect.objectContaining({ name: "TimeoutError" }),
    ]);
    finish(Response.json(providerBody));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.records).toHaveLength(1);
  });

  test("une requête concurrente conserve son propre délai et ses propres cookies", async () => {
    vi.useFakeTimers();
    const finish: ((response: Response) => void)[] = [];
    vi.stubGlobal("fetch", (url: string, options: RequestInit) => {
      const path = new URL(url).pathname.split("/").at(-1)!;
      paths.push(path);
      outgoingCookies.push(new Headers(options.headers).get("cookie") ?? "");
      if (path === "list-accounts")
        return Promise.resolve(Response.json(providerBody));
      return new Promise<Response>((resolve) => {
        finish.push(resolve);
      });
    });
    const first = server.getSession(requestHeaders());
    await vi.advanceTimersByTimeAsync(2_000);
    const otherHeaders = requestHeaders();
    otherHeaders.set(
      "cookie",
      otherHeaders
        .get("cookie")!
        .replace("synthetic-token", "synthetic-second-token"),
    );
    let secondCompleted = false;
    const second = server.getSession(otherHeaders).then((value) => {
      secondCompleted = true;
      return value;
    });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(await first).toBeNull();
    expect(secondCompleted).toBe(false);
    finish[1]!(Response.json(managedSession()));
    await vi.advanceTimersByTimeAsync(0);
    expect((await second)?.user.id).toBe("local-user");
    expect(outgoingCookies).toEqual([
      "__Secure-neon-auth.session_token=synthetic-token",
      "__Secure-neon-auth.session_token=synthetic-second-token",
      "__Secure-neon-auth.session_token=synthetic-second-token",
    ]);
    finish[0]!(Response.json(managedSession()));
    await vi.advanceTimersByTimeAsync(0);
    expect(paths).toEqual(["get-session", "get-session", "list-accounts"]);
    expect(vi.getTimerCount()).toBe(0);
  });

  test("une transaction qui démarre après l’échéance ne crée aucune liaison locale", async () => {
    vi.useFakeTimers();
    let resume!: () => void;
    state.transactionDelay = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const pending = server.getSession(requestHeaders());
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await pending).toBeNull();
    resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(state.records).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  test("le middleware coupe une page bloquée et annule la lecture de cache lorsque le SDK supporte le signal", async () => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, "timeout").mockImplementation((duration) => {
      const controller = new AbortController();
      setTimeout(
        () =>
          controller.abort(
            new DOMException("Synthetic timeout", "TimeoutError"),
          ),
        duration,
      );
      return controller.signal;
    });
    const signals: (AbortSignal | null | undefined)[] = [];
    vi.stubGlobal("fetch", (_url: string, options: RequestInit) => {
      paths.push("get-session");
      signals.push(options.signal);
      return stalledResponse(options.signal);
    });
    const { NextRequest } = await import("next/server");
    let completed = false;
    const pending = appProxy
      .proxy(
        new NextRequest("https://mercurial.example.test/?view=PRIVATE_VIEW", {
          headers: requestHeaders(),
        }),
      )
      .then((response) => {
        completed = true;
        return response;
      });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(completed).toBe(true);
    const response = await pending;
    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).pathname).toBe(
      "/sign-in",
    );
    expect(response.headers.get("X-Request-Id")).toBeTruthy();
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(signals[0]?.aborted).toBe(true);
    // The unsupported upstream fallback must not receive an additional budget
    // followed by another fresh policy read.
    expect(paths).toEqual(["get-session", "get-session"]);
    expect(state.records).toHaveLength(1);
    expect(logs.join("\n")).toContain('"type":"TimeoutError"');
    expect(logs.join("\n")).not.toContain("PRIVATE_VIEW");
  });

  test("un échange OAuth bloqué refuse une API avec sa référence corrélée", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => stalledResponse());
    const { NextRequest } = await import("next/server");
    let completed = false;
    const pending = appProxy
      .proxy(
        new NextRequest(
          "https://mercurial.example.test/api/mercurial/inventories?neon_auth_session_verifier=PRIVATE_VERIFIER",
          {
            headers: {
              cookie: "__Secure-neon-auth.session_challenge=PRIVATE_CHALLENGE",
            },
          },
        ),
      )
      .then((response) => {
        completed = true;
        return response;
      });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(completed).toBe(true);
    const response = await pending;
    expect(response.status).toBe(401);
    expect((await response.json()).requestId).toBe(
      response.headers.get("X-Request-Id"),
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(logs.join("\n")).not.toContain("PRIVATE_");
  });

  test("la déconnexion du client annule immédiatement l’autorisation sans propager sa raison privée", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => stalledResponse());
    const { NextRequest } = await import("next/server");
    const controller = new AbortController();
    const pending = appProxy.proxy(
      new NextRequest(
        "https://mercurial.example.test/api/mercurial/inventories?neon_auth_session_verifier=PRIVATE_VERIFIER",
        {
          signal: controller.signal,
          headers: {
            cookie: "__Secure-neon-auth.session_challenge=PRIVATE_CHALLENGE",
          },
        },
      ),
    );
    await vi.advanceTimersByTimeAsync(0);
    controller.abort(new Error("PRIVATE_DISCONNECT_REASON"));
    expect((await pending).status).toBe(401);
    expect(logs.join("\n")).toContain('"type":"AbortError"');
    expect(logs.join("\n")).not.toContain("PRIVATE_");
    expect(vi.getTimerCount()).toBe(0);
  });

  test("le callback Google expire en 503 sans bloquer la santé locale ni exposer sa requête", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => stalledResponse());
    const { NextRequest } = await import("next/server");
    let completed = false;
    const pending = routes
      .GET(await googleCallbackRequest(), {
        params: Promise.resolve({ path: ["callback", "google"] }),
      })
      .then((response) => {
        completed = true;
        return response;
      });
    const health = await routes.GET(
      new NextRequest("https://mercurial.example.test/api/auth/ok"),
      { params: Promise.resolve({ path: ["ok"] }) },
    );
    expect(health.status).toBe(200);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(completed).toBe(true);
    const response = await pending;
    expect(response.status).toBe(503);
    expect((await response.json()).requestId).toBe(
      response.headers.get("X-Request-Id"),
    );
    expect(logs.join("\n")).toContain('"type":"TimeoutError"');
    expect(logs.join("\n")).not.toContain("PRIVATE_CODE");
  });

  test("un callback qui ne termine pas son corps est annulé après cinq secondes", async () => {
    vi.useFakeTimers();
    const cancel = vi.fn();
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(
          new ReadableStream({
            start: (controller) =>
              controller.enqueue(
                new TextEncoder().encode('{"private":"PRIVATE_BODY'),
              ),
            cancel,
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
    );
    let completed = false;
    const pending = routes
      .GET(await googleCallbackRequest(), {
        params: Promise.resolve({ path: ["callback", "google"] }),
      })
      .then((response) => {
        completed = true;
        return response;
      });
    await vi.advanceTimersByTimeAsync(4_999);
    expect(completed).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(completed).toBe(true);
    const response = await pending;
    expect(response.status).toBe(503);
    expect(cancel).toHaveBeenCalledOnce();
    expect((await response.json()).requestId).toBe(
      response.headers.get("X-Request-Id"),
    );
    expect(logs.join("\n")).not.toContain("PRIVATE_BODY");
    expect(vi.getTimerCount()).toBe(0);
  });

  test("des transports bloqués gardent un nombre borné de slots jusqu’à leur vraie résolution", async () => {
    vi.useFakeTimers();
    let blocked = true;
    const reported: unknown[] = [];
    vi.stubGlobal("fetch", (url: string) => {
      const path = new URL(url).pathname.split("/").at(-1)!;
      paths.push(path);
      if (blocked) return stalledResponse();
      return Promise.resolve(
        Response.json(path === "get-session" ? managedSession() : providerBody),
      );
    });
    const pending = Array.from({ length: 8 }, () =>
      server.getSession(requestHeaders()),
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(paths).toHaveLength(8);
    let overflowCompleted = false;
    const overflow = server
      .getSession(requestHeaders(), (error) => reported.push(error))
      .then((value) => {
        overflowCompleted = true;
        return value;
      });
    await vi.advanceTimersByTimeAsync(0);
    expect(overflowCompleted).toBe(true);
    expect(await overflow).toBeNull();
    expect(reported).toEqual([expect.objectContaining({ status: 503 })]);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await Promise.all(pending)).toEqual(Array(8).fill(null));
    expect(await server.getSession(requestHeaders())).toBeNull();
    expect(paths).toHaveLength(8);
    blocked = false;
    for (const release of releaseStalls) release();
    await vi.advanceTimersByTimeAsync(0);
    expect((await server.getSession(requestHeaders()))?.user.id).toBe(
      "local-user",
    );
    expect(paths).toHaveLength(10);
    expect(vi.getTimerCount()).toBe(0);
  });
});
