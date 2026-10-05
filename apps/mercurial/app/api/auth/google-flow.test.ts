import {
  createHash,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from "node:crypto";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

vi.mock(
  "../../../../../libs/mercurial/auth/node_modules/server-only/index.js",
  () => ({}),
);

import { withAuthDeadline } from "../../../../../libs/mercurial/auth/deadline";
import {
  beginGoogleAuthorization,
  completeGoogleAuthorization,
  type GoogleFlowConfig,
} from "../../../../../libs/mercurial/auth/google-flow";
import {
  GOOGLE_STATE_COOKIE,
  openGoogleOAuthState,
} from "../../../../../libs/mercurial/auth/google-proof";

const config: GoogleFlowConfig = {
  secret: "synthetic-state-secret-with-at-least-32-characters",
  origin: "https://mercurial.example.test",
  issuer: "https://synthetic.neonauth.example.test/neondb/auth",
  clientId: "synthetic-google-client.apps.googleusercontent.com",
  clientSecret: "synthetic-google-client-secret",
  allowedDomain: "lepetitsaintthomas.com",
};
const tokenEndpoint = "https://oauth2.googleapis.com/token";
const certsEndpoint = "https://www.googleapis.com/oauth2/v3/certs";
let privateKey: KeyObject;
let wrongPrivateKey: KeyObject;
let jwks: { keys: Record<string, unknown>[] };

beforeAll(() => {
  const pair = generateKeyPairSync("rsa", { modulusLength: 2048 });
  privateKey = pair.privateKey;
  wrongPrivateKey = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  }).privateKey;
  jwks = {
    keys: [
      {
        ...pair.publicKey.export({ format: "jwk" }),
        kid: "synthetic-key",
        alg: "RS256",
        use: "sig",
      },
    ],
  };
});
beforeEach(() => {
  vi.stubGlobal("fetch", async () => {
    throw new Error("Unexpected external request in synthetic test");
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function beginning(returnTo: unknown = "/reports?month=2026-10#totals") {
  const response = beginGoogleAuthorization(returnTo, config);
  const body = (await response.json()) as { url: string; redirect: boolean };
  const cookie = response.headers
    .getSetCookie()
    .find((value) => value.startsWith(`${GOOGLE_STATE_COOKIE}=`));
  if (!cookie) throw new Error("State cookie missing");
  const cookiePair = cookie.split(";")[0];
  const state = openGoogleOAuthState(
    cookiePair.slice(cookiePair.indexOf("=") + 1),
    config,
  );
  if (!state) throw new Error("Sealed state cannot be opened");
  return { response, body, url: new URL(body.url), cookie, cookiePair, state };
}

function jwt(
  nonce: string,
  claims: Record<string, unknown> = {},
  key = privateKey,
  header: Record<string, unknown> = {},
) {
  const seconds = Math.floor(Date.now() / 1000);
  const protectedHeader = Buffer.from(
    JSON.stringify({
      alg: "RS256",
      kid: "synthetic-key",
      typ: "JWT",
      ...header,
    }),
  ).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({
      iss: "https://accounts.google.com",
      aud: config.clientId,
      sub: "123456789012345678901",
      iat: seconds,
      exp: seconds + 3600,
      nonce,
      email: "team@lepetitsaintthomas.com",
      email_verified: true,
      ...claims,
    }),
  ).toString("base64url");
  const input = `${protectedHeader}.${payload}`;
  return `${input}.${sign("sha256", Buffer.from(input), key).toString("base64url")}`;
}

function callback(
  flow: Awaited<ReturnType<typeof beginning>>,
  query?: URLSearchParams,
  cookie = flow.cookiePair,
  origin = config.origin,
) {
  const params =
    query ??
    new URLSearchParams({ code: "4/synthetic-code", state: flow.state.state });
  return new Request(`${origin}/api/auth/callback/google?${params}`, {
    headers: { Cookie: cookie },
  });
}

function provider(
  idToken: string,
  options: {
    tokenResponse?: () => Response;
    keyResponse?: () => Response;
  } = {},
) {
  const requests: {
    url: string;
    method: string;
    body: URLSearchParams;
    headers: Headers;
    redirect: RequestRedirect | undefined;
    credentials: RequestCredentials | undefined;
    signal: AbortSignal | null | undefined;
  }[] = [];
  vi.stubGlobal(
    "fetch",
    async (input: string | URL | Request, init: RequestInit = {}) => {
      const url = input instanceof Request ? input.url : String(input);
      requests.push({
        url,
        method: init.method ?? "GET",
        body: new URLSearchParams(String(init.body ?? "")),
        headers: new Headers(init.headers),
        redirect: init.redirect,
        credentials: init.credentials,
        signal: init.signal,
      });
      if (url === tokenEndpoint)
        return (
          options.tokenResponse?.() ??
          Response.json({
            access_token: "synthetic-unused-access-token",
            expires_in: 3600,
            token_type: "Bearer",
            id_token: idToken,
          })
        );
      if (url === certsEndpoint)
        return options.keyResponse?.() ?? Response.json(jwks);
      throw new Error("Unexpected provider endpoint");
    },
  );
  return requests;
}

function complete(request: Request, options = config) {
  return withAuthDeadline(request, (deadline) =>
    completeGoogleAuthorization(request, options, deadline),
  );
}

describe("parcours Google lié à un état serveur scellé", () => {
  test("démarre chez Google avec nonce et PKCE, sans exposer le vérificateur ni le secret", async () => {
    const flow = await beginning();
    expect(flow.response.status).toBe(200);
    expect(flow.body.redirect).toBe(true);
    expect(flow.response.headers.get("Cache-Control")).toBe("no-store");
    expect(flow.url.origin + flow.url.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(flow.url.searchParams.get("client_id")).toBe(config.clientId);
    expect(flow.url.searchParams.get("redirect_uri")).toBe(
      "https://mercurial.example.test/api/auth/callback/google",
    );
    expect(flow.url.searchParams.get("scope")).toBe("openid email profile");
    expect(flow.url.searchParams.get("response_type")).toBe("code");
    expect(flow.url.searchParams.get("prompt")).toBe("select_account");
    expect(flow.url.searchParams.get("state")).toBe(flow.state.state);
    expect(flow.url.searchParams.get("nonce")).toBe(flow.state.nonce);
    expect(flow.url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(flow.url.searchParams.get("code_challenge")).toBe(
      createHash("sha256").update(flow.state.verifier).digest("base64url"),
    );
    expect(flow.body.url).not.toContain(flow.state.verifier);
    expect(flow.body.url).not.toContain(config.clientSecret);
    expect(flow.cookie).toContain("HttpOnly");
    expect(flow.cookie).toContain("Secure");
    expect(flow.cookie).toContain("SameSite=Lax");
    expect(flow.cookie).toContain("Path=/");
    expect(flow.cookie).toContain("Max-Age=600");
    expect(flow.cookie).not.toContain("Domain=");
    expect(flow.state.returnTo).toBe("/reports?month=2026-10#totals");
  });

  test("conserve uniquement un retour relatif vers la même origine", async () => {
    const response = beginGoogleAuthorization(undefined, config);
    const pair = response.headers.getSetCookie()[0].split(";")[0];
    expect(
      openGoogleOAuthState(pair.slice(pair.indexOf("=") + 1), config)?.returnTo,
    ).toBe("/");
    expect((await beginning(`${config.origin}/reports`)).state.returnTo).toBe(
      "/reports",
    );
  });

  test.each([
    null,
    42,
    {},
    "//outside.example.test",
    "/\\outside.example.test",
    "https://outside.example.test",
    "javascript:alert(1)",
    "/%2f%2foutside.example.test",
    "/%252foutside.example.test",
    "/\nreports",
    " /reports",
    `/${"a".repeat(2048)}`,
  ])("refuse un retour non sûr avant tout échange: %s", (returnTo) => {
    expect(() => beginGoogleAuthorization(returnTo, config)).toThrow();
  });

  test("chaque démarrage remplace state, nonce et PKCE par des valeurs indépendantes", async () => {
    const first = await beginning();
    const second = await beginning();
    expect(first.state.state).not.toBe(second.state.state);
    expect(first.state.nonce).not.toBe(second.state.nonce);
    expect(first.state.verifier).not.toBe(second.state.verifier);
    expect(first.state.state).not.toBe(first.state.nonce);
  });

  test("échange le code et vérifie réellement le JWT RSA avec les seules URLs Google fixes", async () => {
    const flow = await beginning();
    const idToken = jwt(flow.state.nonce);
    const requests = provider(idToken);
    const result = await complete(callback(flow));
    expect(result.google).toEqual({
      subject: "123456789012345678901",
      email: "team@lepetitsaintthomas.com",
    });
    expect(result.nonce).toBe(flow.state.nonce);
    expect(result.returnTo).toBe("/reports?month=2026-10#totals");
    expect(createHash("sha256").update(result.idToken).digest("hex")).toBe(
      createHash("sha256").update(idToken).digest("hex"),
    );
    expect(requests.map(({ url }) => url)).toEqual([
      tokenEndpoint,
      certsEndpoint,
    ]);
    const exchange = requests[0];
    expect(exchange.method).toBe("POST");
    expect(exchange.body.get("code")).toBe("4/synthetic-code");
    expect(exchange.body.get("grant_type")).toBe("authorization_code");
    expect(exchange.body.get("redirect_uri")).toBe(
      "https://mercurial.example.test/api/auth/callback/google",
    );
    expect(exchange.body.get("code_verifier")).toBe(flow.state.verifier);
    expect(exchange.body.get("client_id")).toBe(config.clientId);
    expect(exchange.body.get("client_secret")).toBe(config.clientSecret);
    expect(exchange.headers.get("content-type")).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(
      requests.every(
        ({ redirect, credentials, headers }) =>
          redirect === "error" &&
          credentials === "omit" &&
          !headers.has("cookie"),
      ),
    ).toBe(true);
  });

  test.each(["https://accounts.google.com", "accounts.google.com"])(
    "accepte seulement les deux émetteurs Google documentés: %s",
    async (issuer) => {
      const flow = await beginning();
      provider(jwt(flow.state.nonce, { iss: issuer }));
      expect((await complete(callback(flow))).google.subject).toBe(
        "123456789012345678901",
      );
    },
  );

  test.each([
    { iss: "https://accounts.google.com.attacker.test" },
    { aud: "another-client" },
    { exp: 1 },
    { iat: Math.floor(Date.now() / 1000) + 3600 },
    { iat: 1 },
    { iat: null },
    { exp: null },
    { sub: "" },
    { sub: "a".repeat(256) },
    { sub: "bad\u0000subject" },
    { nonce: "different-nonce" },
    { nonce: null },
    { email_verified: false },
    { email_verified: "true" },
    { email: "team@outside.example.test" },
    { email: "team@lepetitsaintthomas.com.attacker.test" },
    { azp: "another-client" },
    { aud: [config.clientId, "another-client"] },
  ])(
    "refuse des claims invalides malgré une vraie signature RSA: %j",
    async (claims) => {
      const flow = await beginning();
      provider(jwt(flow.state.nonce, claims));
      await expect(complete(callback(flow))).rejects.toMatchObject({
        status: expect.any(Number),
      });
    },
  );

  test("un jeton destiné à plusieurs audiences exige un présentateur égal au client configuré", async () => {
    const flow = await beginning();
    provider(
      jwt(flow.state.nonce, {
        aud: [config.clientId, "another-client"],
        azp: config.clientId,
        email: "TEAM@LEPETITSAINTTHOMAS.COM",
      }),
    );
    expect((await complete(callback(flow))).google.email).toBe(
      "team@lepetitsaintthomas.com",
    );
  });

  test("une clé RSA étrangère et un algorithme inattendu ne deviennent jamais une identité", async () => {
    const flow = await beginning();
    provider(jwt(flow.state.nonce, {}, wrongPrivateKey));
    await expect(complete(callback(flow))).rejects.toMatchObject({
      status: 401,
    });
    provider(jwt(flow.state.nonce, {}, privateKey, { alg: "RS512" }));
    await expect(complete(callback(flow))).rejects.toMatchObject({
      status: 401,
    });
  });

  test.each([
    "missing-cookie",
    "duplicate-cookie",
    "wrong-state",
    "duplicate-code",
    "duplicate-state",
    "duplicate-metadata",
    "provider-error",
    "oversized-code",
    "wrong-origin",
  ])("refuse %s avant toute requête contenant le code", async (reason) => {
    const flow = await beginning();
    const query = new URLSearchParams({
      code: "4/synthetic-code",
      state: flow.state.state,
    });
    let cookie = flow.cookiePair;
    let origin = config.origin;
    if (reason === "missing-cookie") cookie = "";
    if (reason === "duplicate-cookie") cookie += `; ${flow.cookiePair}`;
    if (reason === "wrong-state") query.set("state", "a".repeat(43));
    if (reason === "duplicate-code") query.append("code", "different");
    if (reason === "duplicate-state") query.append("state", flow.state.state);
    if (reason === "duplicate-metadata") {
      query.append("scope", "email");
      query.append("scope", "profile");
    }
    if (reason === "provider-error") query.set("error", "access_denied");
    if (reason === "oversized-code") query.set("code", "a".repeat(4097));
    if (reason === "wrong-origin") origin = "https://outside.example.test";
    const requests = provider(jwt(flow.state.nonce));
    await expect(
      complete(callback(flow, query, cookie, origin)),
    ).rejects.toMatchObject({ status: 400 });
    expect(requests).toHaveLength(0);
  });

  test("un état expiré ou scellé pour un autre issuer ne lance pas d’échange", async () => {
    vi.useFakeTimers();
    const flow = await beginning();
    const requests = provider(jwt(flow.state.nonce));
    vi.setSystemTime(Date.now() + 600_000);
    await expect(complete(callback(flow))).rejects.toMatchObject({
      status: 400,
    });
    vi.setSystemTime(Date.now() - 600_000);
    await expect(
      complete(callback(flow), {
        ...config,
        issuer: "https://different.neonauth.example.test/auth",
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(requests).toHaveLength(0);
  });

  test("le callback standalone accepte le Host public sans utiliser son URL interne pour l’échange", async () => {
    const flow = await beginning();
    const requests = provider(jwt(flow.state.nonce));
    const query = new URLSearchParams({
      code: "4/synthetic-code",
      state: flow.state.state,
    });
    const request = new Request(
      `https://0.0.0.0:3000/api/auth/callback/google?${query}`,
      {
        headers: { Host: "mercurial.example.test", Cookie: flow.cookiePair },
      },
    );
    expect((await complete(request)).google.subject).toBe(
      "123456789012345678901",
    );
    expect(requests[0].body.get("redirect_uri")).toBe(
      `${config.origin}/api/auth/callback/google`,
    );
  });

  test.each(["wrong-host", "internal-without-host", "forwarded-host-only"])(
    "le callback refuse %s avant tout échange",
    async (reason) => {
      const flow = await beginning();
      const requests = provider(jwt(flow.state.nonce));
      const query = new URLSearchParams({
        code: "4/synthetic-code",
        state: flow.state.state,
      });
      const headers = new Headers({ Cookie: flow.cookiePair });
      if (reason === "wrong-host") headers.set("Host", "outside.example.test");
      if (reason === "forwarded-host-only")
        headers.set("X-Forwarded-Host", "mercurial.example.test");
      const request = new Request(
        `${reason === "wrong-host" ? config.origin : "https://0.0.0.0:3000"}/api/auth/callback/google?${query}`,
        { headers },
      );
      await expect(complete(request)).rejects.toMatchObject({ status: 400 });
      expect(requests).toHaveLength(0);
    },
  );

  test.each([
    "provider-failure",
    "redirect",
    "invalid-json",
    "oversized-body",
    "missing-token",
  ])(
    "refuse %s sans propager les réponses privées du fournisseur",
    async (reason) => {
      const flow = await beginning();
      const responses: Record<string, () => Response> = {
        "provider-failure": () =>
          Response.json({ error: "PRIVATE_PROVIDER_TOKEN" }, { status: 400 }),
        redirect: () =>
          new Response(null, {
            status: 302,
            headers: { Location: "https://outside.example.test" },
          }),
        "invalid-json": () => new Response("PRIVATE_PROVIDER_TOKEN"),
        "oversized-body": () =>
          Response.json({ id_token: "PRIVATE_PROVIDER_TOKEN".repeat(4000) }),
        "missing-token": () =>
          Response.json({ access_token: "PRIVATE_PROVIDER_TOKEN" }),
      };
      const requests = provider(jwt(flow.state.nonce), {
        tokenResponse: responses[reason],
      });
      const error = await complete(callback(flow)).catch(
        (value: unknown) => value,
      );
      expect(error).toMatchObject({ status: expect.any(Number) });
      expect(String(error)).not.toContain("PRIVATE_PROVIDER_TOKEN");
      expect(requests.map(({ url }) => url)).toEqual([tokenEndpoint]);
    },
  );

  test.each([
    "provider-failure",
    "redirect",
    "invalid-json",
    "oversized-body",
    "unusable-key",
  ])("refuse des clés JWKS %s sans suivre une autre URL", async (reason) => {
    const flow = await beginning();
    const responses: Record<string, () => Response> = {
      "provider-failure": () =>
        Response.json({ error: "PRIVATE_PROVIDER_KEY" }, { status: 503 }),
      redirect: () =>
        new Response(null, {
          status: 302,
          headers: { Location: "https://outside.example.test" },
        }),
      "invalid-json": () => new Response("PRIVATE_PROVIDER_KEY"),
      "oversized-body": () =>
        Response.json({ keys: [], extra: "PRIVATE_PROVIDER_KEY".repeat(4000) }),
      "unusable-key": () => Response.json({ keys: [] }),
    };
    const requests = provider(jwt(flow.state.nonce), {
      keyResponse: responses[reason],
    });
    const error = await complete(callback(flow)).catch(
      (value: unknown) => value,
    );
    expect(error).toMatchObject({ status: expect.any(Number) });
    expect(String(error)).not.toContain("PRIVATE_PROVIDER_KEY");
    expect(requests.map(({ url }) => url)).toEqual([
      tokenEndpoint,
      certsEndpoint,
    ]);
  });

  test("une requête déjà annulée ne lance aucun échange Google", async () => {
    const flow = await beginning();
    const requests = provider(jwt(flow.state.nonce));
    const abort = new AbortController();
    abort.abort();
    const request = new Request(callback(flow), { signal: abort.signal });
    await expect(complete(request)).rejects.toMatchObject({
      name: "AbortError",
      status: 503,
    });
    expect(requests).toHaveLength(0);
  });

  test("huit échanges bloqués bornent le travail et les annulations libèrent les places", async () => {
    vi.useFakeTimers();
    const flow = await beginning();
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      async (_input: string | URL | Request, init: RequestInit = {}) => {
        calls++;
        return await new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener(
            "abort",
            () => reject(init.signal?.reason),
            { once: true },
          );
        });
      },
    );
    const stalled = Array.from({ length: 8 }, () =>
      complete(callback(flow)).then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      ),
    );
    await vi.advanceTimersByTimeAsync(0);
    const unavailable = await complete(callback(flow)).catch(
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(5000);
    const failures = await Promise.all(stalled);
    expect(unavailable).toMatchObject({ status: 503 });
    expect(calls).toBe(8);
    expect(failures).toEqual(
      Array.from({ length: 8 }, () => ({
        error: expect.objectContaining({ name: "TimeoutError", status: 503 }),
      })),
    );
    provider(jwt(flow.state.nonce));
    expect((await complete(callback(flow))).google.subject).toBe(
      "123456789012345678901",
    );
  });

  test.each(["token-headers", "token-body", "jwks-headers", "jwks-body"])(
    "l’échéance commune annule %s et refuse l’identité",
    async (phase) => {
      vi.useFakeTimers();
      const flow = await beginning();
      const idToken = jwt(flow.state.nonce);
      let stalledSignal: AbortSignal | undefined;
      let bodyCancelled = false;
      vi.stubGlobal(
        "fetch",
        async (input: string | URL | Request, init: RequestInit = {}) => {
          const url = input instanceof Request ? input.url : String(input);
          const current = url === tokenEndpoint ? "token" : "jwks";
          if (phase.startsWith(current)) {
            stalledSignal = init.signal ?? undefined;
            if (phase.endsWith("headers"))
              return await new Promise<Response>((_resolve, reject) => {
                stalledSignal?.addEventListener(
                  "abort",
                  () => reject(stalledSignal?.reason),
                  { once: true },
                );
              });
            return new Response(
              new ReadableStream<Uint8Array>({
                cancel() {
                  bodyCancelled = true;
                },
              }),
              { headers: { "Content-Type": "application/json" } },
            );
          }
          return Response.json(
            current === "token" ? { id_token: idToken } : jwks,
          );
        },
      );
      const result = complete(callback(flow)).then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      );
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await result).toMatchObject({
        error: { name: "TimeoutError", status: 503 },
      });
      expect(stalledSignal?.aborted).toBe(true);
      if (phase.endsWith("body")) expect(bodyCancelled).toBe(true);
    },
  );
});
