import { beforeEach, describe, expect, test, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const redirect = vi.hoisted(() =>
  vi.fn((destination: string) => {
    throw new Error(`REDIRECT:${destination}`);
  })
);

vi.mock("@lpst/mercurial-auth/server", () => ({ getSession }));
vi.mock("next/navigation", () => ({ redirect }));

import Page from "./page";

describe("protection du tableau de bord", () => {
  beforeEach(() => {
    getSession.mockReset();
    redirect.mockClear();
  });

  test("redirige directement vers la connexion sans session", async () => {
    getSession.mockResolvedValue(null);
    await expect(Page()).rejects.toThrow("REDIRECT:/sign-in");
    expect(redirect).toHaveBeenCalledWith("/sign-in");
  });

  test("rend l'application avec une session autorisée", async () => {
    getSession.mockResolvedValue({
      session: { id: "session-1" },
      user: {
        id: "user-1",
        name: "Employé",
        email: "employe@lepetitsaintthomas.com",
        emailVerified: true,
      },
    });
    const page = await Page();
    expect(page).toBeTruthy();
    expect(redirect).not.toHaveBeenCalled();
  });
});
