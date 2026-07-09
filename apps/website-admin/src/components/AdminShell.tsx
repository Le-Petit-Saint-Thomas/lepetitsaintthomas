'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu as MenuIcon, X } from 'lucide-react';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from '@lpst/api-hooks/auth';
import { PropertyProvider, usePropertyContext } from './PropertyProvider';
import { AdminSidebar } from './AdminSidebar';
import { ComingSoon } from './ComingSoon';

/**
 * Auth-aware chrome. Authenticated → persistent left sidebar (desktop) or a top
 * bar + hamburger drawer (mobile). Unauthenticated / loading → full-bleed so the
 * login screen and guard spinners render without navigation.
 */
function Chrome({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const { property } = usePropertyContext();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // A "coming_soon" property (Le Clos) has no backend yet: render the calm
  // placeholder INSTEAD of the section content so its data hooks never mount
  // and no network request fires.
  const comingSoon = property.status !== 'live';

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  if (!isAuthenticated) {
    return <div className="min-h-screen bg-cream">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-cream md:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border md:block">
        <AdminSidebar />
      </aside>

      {/* Mobile top bar */}
      <header className="grid grid-cols-[2.25rem_1fr_2.25rem] items-center border-b border-border bg-white px-4 py-3 md:hidden">
        {/* Spacer mirroring the hamburger so the logo centres in the row. */}
        <span aria-hidden className="size-9" />
        <Link href="/" className="flex items-center justify-center">
          <Image
            src="/logos/logo-orange.svg"
            alt="Le Petit Saint Thomas"
            width={160}
            height={40}
            priority
            className="h-6 w-auto"
          />
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Ouvrir le menu"
          className="inline-flex size-9 items-center justify-center justify-self-end text-foreground/70 transition-colors hover:text-primary"
        >
          <MenuIcon className="size-6" />
        </button>
      </header>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setDrawerOpen(false)}
            aria-hidden
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[82%] border-r border-border shadow-xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Fermer le menu"
              className="absolute right-2 top-3 z-10 inline-flex size-9 items-center justify-center text-foreground/60 transition-colors hover:text-primary"
            >
              <X className="size-5" />
            </button>
            <AdminSidebar onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1">
        {comingSoon ? <ComingSoon /> : children}
      </main>
    </div>
  );
}

/**
 * Admin chrome — separate from the public marketing layout (no nav/footer/
 * smooth-scroll). Provides the auth + property contexts, the backoffice frame
 * and the toast host. Fully Ant-free.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <PropertyProvider>
        <Chrome>{children}</Chrome>
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              borderRadius: 0,
              fontFamily: 'var(--font-barlow)',
            },
          }}
        />
      </PropertyProvider>
    </AuthProvider>
  );
}
