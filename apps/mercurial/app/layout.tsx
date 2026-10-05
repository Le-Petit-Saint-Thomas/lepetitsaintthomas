import "./design-system.css";
import "./styles.css";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Mercurial · Le Petit Saint Thomas",
  description: "Factures, mercuriales et inventaire du Petit Saint Thomas.",
};

interface RootLayoutProperties {
  readonly children: ReactNode;
}

const RootLayout = ({ children }: RootLayoutProperties) => (
  <html className={`${GeistSans.variable} ${GeistMono.variable}`} lang="fr">
    <body className={`${GeistSans.className} antialiased`}>{children}</body>
  </html>
);

export default RootLayout;
