import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

vi.mock("@lpst/mercurial-auth/client", () => ({
  authClient: { signIn: { social: vi.fn() }, signOut: vi.fn() },
}));

import { beginGoogleSignIn, SignInButton } from "./sign-in-button";

describe("bouton Google de connexion", () => {
  test("affiche la marque Google à côté du libellé", () => {
    const html = renderToStaticMarkup(createElement(SignInButton, { callbackURL: "/" }));

    expect(html).toContain("Continuer avec Google");
    expect(html).toContain('data-vendor="google"');
  });

  test("rétablit le bouton et affiche une erreur si la requête est rejetée", async () => {
    const result = await beginGoogleSignIn(async () => {
      throw new Error("Failed to fetch");
    }, "/");

    expect(result.error).toContain("Connexion impossible");
  });

  test("renvoie les erreurs OAuth gérées vers la page de connexion", async () => {
    let input: unknown;
    await beginGoogleSignIn(async (request) => { input = request; return {}; }, "/?view=inventory");
    expect(input).toEqual({ provider: "google", callbackURL: "/?view=inventory", errorCallbackURL: "/sign-in" });
  });
});
