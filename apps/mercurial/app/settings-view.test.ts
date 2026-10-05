import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Settings, Warehouse, FileText, ListFilter } from "lucide-react";
import { describe, expect, test, vi } from "vitest";

vi.mock("@lpst/mercurial-auth/client", () => ({ authClient: { signOut: vi.fn() } }));

import { Sidebar, SidebarProvider } from "./components/sidebar";
import type { PublicGmailConnection } from "@/lib/gmail/public";
import { SettingsView } from "./views/settings-view";

const props = {
  user: { name: "Le Petit St Thomas", email: "admin@lepetitsaintthomas.com" },
  gmailConnections: [] as PublicGmailConnection[], gmailLoading: false,
  onRefreshGmail: () => undefined, onRefreshOneGmail: () => undefined, onDisconnectGmail: () => undefined,
};

describe("Paramètres Mercurial", () => {
  test("keeps Documents secondary and Paramètres in the sidebar footer", () => {
    const html = renderToStaticMarkup(createElement(SidebarProvider, null, createElement(Sidebar, {
      current: "parametres",
      items: [
        { id: "inventaire", label: "Inventaire", icon: Warehouse },
        { id: "mercuriale", label: "Mercuriale", icon: ListFilter },
        { id: "documents", label: "Documents", icon: FileText },
        { id: "parametres", label: "Paramètres", icon: Settings },
      ], onSelect: () => undefined, user: props.user,
    })));
    const main = html.slice(html.indexOf('aria-label="Vues principales"'), html.indexOf("</nav>", html.indexOf('aria-label="Vues principales"')));
    expect(main).toContain("Inventaire");
    expect(main).toContain("Mercuriale");
    expect(main).not.toContain("Documents");
    expect(html).toContain('aria-label="Documents"');
    expect(html.slice(html.indexOf('data-sidebar="footer"'))).toContain("Paramètres");
  });

  test("preserves Gmail OAuth, manual sync, last success and account controls", () => {
    const connection: PublicGmailConnection = {
      id: "conn", emailAddress: "achats@example.com", status: "connected", syncState: "idle",
      progress: { processedMessages: 10, totalMessages: 12 }, discoveredDocuments: 4,
      importedDocuments: 3, duplicateDocuments: 1, failureCount: 0,
      lastSuccessfulSyncAt: "2026-09-28T10:00:00.000Z",
    };
    const html = renderToStaticMarkup(createElement(SettingsView, { ...props, gmailConnections: [connection] }));
    expect(html).toContain("/api/mailboxes/google/connect?returnTo=/&amp;months=12");
    expect(html).toContain("Actualiser les prix");
    expect(html).toContain("Dernière réussite");
    expect(html).toContain("achats@example.com");
    expect(html).toContain("10/12 messages traités");
    expect(html).toContain("Se déconnecter");
    expect(html).not.toContain("Rattacher le catalogue");
  });

  test("shows a helpful Gmail error without an internal code", () => {
    const connection: PublicGmailConnection = {
      id: "conn", emailAddress: "achats@example.com", status: "reauth_required", syncState: "error",
      progress: { processedMessages: 0, totalMessages: 0 }, discoveredDocuments: 0,
      importedDocuments: 0, duplicateDocuments: 0, failureCount: 1, lastError: "gmail_authorization",
    };
    const html = renderToStaticMarkup(createElement(SettingsView, { ...props, gmailConnections: [connection] }));
    expect(html).toContain("Autorisation Gmail à renouveler");
    expect(html).not.toContain("gmail_authorization");
  });
});
