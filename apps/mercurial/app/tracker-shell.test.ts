import {
  Children,
  createElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { FileText, LayoutDashboard, Settings, Warehouse } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

const signOut = vi.hoisted(() => vi.fn());

vi.mock("@lpst/mercurial-auth/client", () => ({ authClient: { signOut } }));

import { Header } from "./components/header";
import {
  AccountMenuItems,
  ACCOUNT_MENU,
  AppChrome,
  Sidebar,
  SidebarProvider,
} from "./components/sidebar";
import { WorkspaceUnavailable } from "./tracker";
import { signOutFromApp } from "./sign-out-button";

const user = { name: "Le Petit St Thomas", email: "admin@lepetitsaintthomas.com" };

const navItems = [
  { id: "factures" as const, label: "Factures", icon: FileText, badge: 12 },
  { id: "mercuriale" as const, label: "Mercuriale", icon: LayoutDashboard },
  { id: "inventaire" as const, label: "Inventaire", icon: Warehouse },
  { id: "parametres" as const, label: "Paramètres", icon: Settings },
];

function chrome(current: "factures" | "parametres" = "factures", onSelect = () => undefined) {
  return createElement(SidebarProvider, null, createElement(Sidebar, {
    current,
    items: navItems,
    onSelect,
    user,
  }));
}

function sidebarMarkup(current: "factures" | "parametres" = "factures") {
  return renderToStaticMarkup(chrome(current));
}

function mainNav(html: string): string {
  const start = html.indexOf('aria-label="Vues principales"');
  const end = html.indexOf("</nav>", start);
  return html.slice(start, end === -1 ? undefined : end);
}

function footer(html: string): string {
  const start = html.indexOf('data-sidebar="footer"');
  return start === -1 ? html.slice(html.indexOf("sidebar-footer")) : html.slice(start);
}

function walk(node: ReactNode, visit: (el: ReactElement) => void) {
  if (Array.isArray(node)) {
    node.forEach((child) => walk(child, visit));
    return;
  }
  if (!isValidElement(node)) return;
  visit(node);
  walk((node.props as { children?: ReactNode }).children, visit);
}

function clickLabeled(tree: ReactElement, label: string) {
  let handler: (() => void) | undefined;
  walk(tree, (el) => {
    const props = el.props as { children?: ReactNode; onClick?: () => void; "aria-label"?: string };
    const childText = Children.toArray(props.children).filter((child) => typeof child === "string").join("");
    if (props["aria-label"] === label || childText === label) {
      handler = props.onClick;
    }
  });
  if (!handler) throw new Error(`aucun gestionnaire pour ${label}`);
  handler();
}

describe("coque authentifiée", () => {
  test("l'en-tête compact affiche le fil d'Ariane et le déclencheur shadcn, sans identité ni Actualiser global", () => {
    const html = renderToStaticMarkup(
      createElement(SidebarProvider, null, createElement(Header, {
        page: "Factures",
        pages: ["Suivi"],
      }))
    );

    expect(html).toContain('data-slot="app-header"');
    expect(html).toContain('data-slot="breadcrumb"');
    expect(html).toContain('data-slot="separator"');
    expect(html).toContain("Fil d&#x27;Ariane");
    expect(html).toContain("Suivi");
    expect(html).toContain("Factures");
    expect(html).toContain("Ouvrir ou fermer le menu");
    expect(html).toContain('data-slot="sidebar-trigger"');
    expect(html).not.toContain("Actualiser");
    expect(html).not.toContain("Employé");
    expect(html).not.toContain("Se déconnecter");
    expect(html).not.toContain("signed-in-user");
  });

  test("la barre latérale compose le Sidebar shadcn avec la marque produit, sans sélecteur d'équipe", () => {
    const html = sidebarMarkup();

    expect(html).toContain('data-slot="sidebar"');
    expect(html).toContain("Vues principales");
    expect(html).toContain("Factures");
    expect(html).toContain("Mercuriale");
    expect(html).toContain("Inventaire");
    expect(html).toContain("Paramètres");
    expect(html).toContain("famille.stock");
    expect(html).toContain('data-slot="sidebar-group-label"');
    expect(html).toContain("Suivi");
    expect(html).toContain('data-slot="sidebar-rail"');
    expect(html).toContain("Le Petit St Thomas");
    expect(html).toContain("admin@lepetitsaintthomas.com");
    expect(html).toContain("LT");
    expect(html).toContain("12");
    expect(html).not.toContain("Acme");
    expect(html).not.toContain("Sélectionner l&#x27;équipe");
    expect(html).not.toContain("Add team");
    expect(html).not.toContain("Suivi local");
    expect(html).not.toContain("Données privées protégées");
    expect(html).not.toContain("nav-tab");
  });

  test("Paramètres reste un item de navigation sélectionnable, au-dessus du menu utilisateur", () => {
    const html = sidebarMarkup();
    const views = mainNav(html);
    const bottom = footer(html);

    expect(views).toContain("Factures");
    expect(views).toContain("Mercuriale");
    expect(views).toContain("Inventaire");
    expect(views).not.toContain("Paramètres");
    expect(bottom).toContain("Paramètres");
    expect(bottom.indexOf("Paramètres")).toBeLessThan(bottom.indexOf("Le Petit St Thomas"));
    expect(html).not.toContain("Ouvrir Paramètres");
  });

  test("Paramètres reste sélectionnable depuis le pied de barre", () => {
    const html = sidebarMarkup("parametres");
    const bottom = footer(html);
    expect(bottom).toContain("Paramètres");
    expect(bottom).toContain('aria-current="page"');
    expect(bottom).toMatch(/type="button"/);
  });

  test("le clic sur le nom n'ouvre pas Paramètres et expose un menu de compte", () => {
    const html = sidebarMarkup();

    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("Menu du compte");
    expect(html).not.toContain("Ouvrir Paramètres");
  });

  test("le menu utilisateur ouvert propose Compte et déclenche la déconnexion", () => {
    const onShowAccount = vi.fn();
    const onSignOut = vi.fn();
    const tree = AccountMenuItems({ onShowAccount, onSignOut });
    const html = renderToStaticMarkup(tree);

    expect(html).toContain(ACCOUNT_MENU.account);
    expect(html).toContain(ACCOUNT_MENU.signOut);
    expect(html).toContain("Se déconnecter");

    clickLabeled(tree, ACCOUNT_MENU.account);
    expect(onShowAccount).toHaveBeenCalledTimes(1);

    clickLabeled(tree, "Se déconnecter");
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  test("la déconnexion du menu passe par authClient.signOut", async () => {
    signOut.mockResolvedValue(undefined);
    const assign = vi.fn();
    await signOutFromApp(assign);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith("/sign-in");
  });

  test("AppChrome enveloppe la barre, l'encart et le déclencheur", () => {
    const html = renderToStaticMarkup(
      createElement(AppChrome, {
        current: "factures",
        items: navItems,
        onSelect: () => undefined,
        user,
        page: "Factures",
        pages: ["Suivi"],
      }, "contenu")
    );

    expect(html).toContain('data-slot="sidebar-wrapper"');
    expect(html).toContain('data-slot="sidebar-inset"');
    expect(html).toContain('data-slot="sidebar-trigger"');
    expect(html).toContain('data-slot="app-header"');
    expect(html).toContain("contenu");
    expect(html).toContain("Factures");
    expect(html).toContain("Menu du compte");
  });

  test("le pied de barre latérale utilise la photo de session quand elle est disponible", () => {
    const html = renderToStaticMarkup(
      createElement(SidebarProvider, null, createElement(Sidebar, {
        current: "parametres",
        items: [{ id: "parametres", label: "Paramètres", icon: Settings }],
        onSelect: () => undefined,
        user: {
          name: "Le Petit St Thomas",
          email: "admin@lepetitsaintthomas.com",
          image: "https://example.com/avatar.png",
        },
      }))
    );

    expect(html).toContain('src="https://example.com/avatar.png"');
    expect(html).not.toContain(">LT<");
  });

  test("un échec de chargement du ledger propose un réessai français", () => {
    const html = renderToStaticMarkup(
      createElement(WorkspaceUnavailable, {
        error: "Impossible de charger les données locales.",
        onRetry: () => undefined,
      })
    );

    expect(html).toContain("Impossible de charger l’espace");
    expect(html).toContain("Impossible de charger les données locales.");
    expect(html).toContain("Réessayer");
    expect(html).not.toContain("Chargement de l’espace local");
  });


});
