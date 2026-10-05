import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import NotFound from "./not-found";

describe("page introuvable", () => {
  test("explique l'erreur en français et propose un retour à l'accueil", () => {
    const html = renderToStaticMarkup(createElement(NotFound));

    expect(html).toContain("Page introuvable");
    expect(html).toContain("Retour à l&#x27;accueil");
    expect(html).toContain('href="/"');
    expect(html).not.toContain("This page could not be found");
  });
});
