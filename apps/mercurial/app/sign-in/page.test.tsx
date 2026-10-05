import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() =>
  vi.fn((destination: string) => {
    throw new Error(`REDIRECT:${destination}`);
  })
);

vi.mock("@repo/auth/server", () => ({ getSession }));
vi.mock("next/navigation", () => ({ redirect }));

import SignInPage from "./page";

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
    expect(redirect).not.toHaveBeenCalled();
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
