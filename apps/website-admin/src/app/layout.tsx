import type { Metadata, Viewport } from "next";
import { goudy, barlow } from "./fonts";
import "./globals.css";
import { AdminShell } from "@/components/AdminShell";

export const metadata: Metadata = {
  title: {
    default: "Administration — Le Petit Saint Thomas",
    template: "%s — Administration Le Petit Saint Thomas",
  },
  description: "Panneau d'administration du Petit Saint Thomas.",
  robots: { index: false, follow: false },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
  },
};

export const viewport: Viewport = {
  // Brand rust (matches the restaurant site and the brand charter).
  themeColor: "#c25e1c",
  colorScheme: "light",
};

// Root layout: the whole app is the admin backoffice, so the admin chrome
// (auth provider + brand header + toast host) wraps every page. French only —
// the admin UI is hardcoded French and needs no next-intl.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr" className={`${goudy.variable} ${barlow.variable}`}>
      {/* Kill the translucent blue tap-highlight mobile browsers paint on tap
          (same rationale as the restaurant app's root layout). */}
      <body
        className="app-shell"
        style={{ WebkitTapHighlightColor: "transparent" }}
      >
        <AdminShell>{children}</AdminShell>
      </body>
    </html>
  );
}
