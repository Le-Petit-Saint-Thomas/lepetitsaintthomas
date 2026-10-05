import { Children, createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() =>
  vi.fn((destination: string) => {
    throw new Error(`REDIRECT:${destination}`);
  })
);

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("next/navigation", () => ({ redirect }));

import SignInPage from "./page";
import { SignInButton } from "./sign-in-button";

function callbackIn(node: ReactNode): string | undefined {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode; callbackURL?: string }>(child)) continue;
    if (child.type === SignInButton) return child.props.callbackURL;
    const nested = callbackIn(child.props.children);
    if (nested) return nested;
  }
}

describe("page de connexion", () => {
  beforeEach(() => {
    getSession.mockReset();
    redirect.mockClear();
  });

  test("rend le bouton Google sans session", async () => {
    getSession.mockResolvedValue(null);
    const page = await SignInPage({ searchParams: Promise.resolve({}) });
    expect(page).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });

  test("renvoie un utilisateur déjà connecté vers l'accueil", async () => {
    getSession.mockResolvedValue({
      session: { id: "session-1" },
      user: { email: "employe@lepetitsaintthomas.com" },
    });
    await expect(
      SignInPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("REDIRECT:/");
    expect(redirect).toHaveBeenCalledWith("/");
  });

  test("refuse un callbackURL externe", async () => {
    getSession.mockResolvedValue(null);
    const page = await SignInPage({
      searchParams: Promise.resolve({ callbackURL: "https://evil.test" }),
    });
    expect(page).toBeTruthy();
    expect(callbackIn(page)).toBe("/");
    expect(redirect).not.toHaveBeenCalled();
  });

  test.each(["//evil.test", "/\\evil.test", "/sign-in?view=private", "/sign-in/nested", "/\nevil.test"])("empêche une redirection de connexion non sûre: %s", async (callbackURL) => {
    getSession.mockResolvedValue(null);
    const page = await SignInPage({ searchParams: Promise.resolve({ callbackURL }) });
    expect(callbackIn(page)).toBe("/");
  });

  test("garde une vue locale valide sans recopier le vérificateur OAuth", async () => {
    getSession.mockResolvedValue(null);
    const page = await SignInPage({ searchParams: Promise.resolve({ callbackURL: "/?view=inventory&neon_auth_session_verifier=PRIVATE_VERIFIER" }) });
    expect(callbackIn(page)).toBe("/?view=inventory");
  });

  test("affiche une erreur française quand Google renvoie error=", async () => {
    getSession.mockResolvedValue(null);
    const page = await SignInPage({
      searchParams: Promise.resolve({ error: "internal_server_error", callbackURL: "/" }),
    });
    const html = renderToStaticMarkup(page as ReturnType<typeof createElement>);

    expect(html).toContain("La connexion Google a échoué");
    expect(html).toContain("role=\"alert\"");
  });
});
