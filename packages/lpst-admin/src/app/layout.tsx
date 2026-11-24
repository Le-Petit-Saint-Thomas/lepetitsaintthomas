import type { Metadata, Viewport } from 'next';

import { AdminShell } from '@/components/admin-shell';

import './globals.css';
import { goudy, barlow } from './fonts';

export const metadata: Metadata = {
  description: "Panneau d'administration du Petit Saint Thomas.",
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
  },
  robots: { follow: false, index: false },
  title: {
    default: 'Administration — Le Petit Saint Thomas',
    template: '%s — Administration Le Petit Saint Thomas',
  },
};

export const viewport: Viewport = {
  colorScheme: 'light',
  // Brand rust (matches the restaurant site and the brand charter).
  themeColor: '#c25e1c',
};

// Root layout: the whole app is the admin backoffice, so the admin chrome
// (auth provider + brand header + toast host) wraps every page. French only —
// the admin UI is hardcoded French and needs no next-intl.
const RootLayout = ({ children }: { children: React.ReactNode }) => (
  <html lang="fr" className={`${goudy.variable} ${barlow.variable}`}>
    {/* Kill the translucent blue tap-highlight mobile browsers paint on tap
          (same rationale as the restaurant app's root layout). */}
    <body
      className="app-shell"
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      <AdminShell>{children}</AdminShell>
    </body>
  </html>
);

export default RootLayout;
