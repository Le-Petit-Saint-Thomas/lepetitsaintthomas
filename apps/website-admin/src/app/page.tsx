'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useGoogleAuth } from '@lpst/api-hooks/auth';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.65l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.22V7.04H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.04l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

function AdminHome() {
  const { user, isAuthenticated, isLoading, login } = useGoogleAuth();
  const params = useSearchParams();
  const authFailed = params?.get('error') === 'auth_failed';

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div
          className="size-9 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
          role="status"
          aria-label="Chargement"
        />
      </div>
    );
  }

  if (isAuthenticated && user) {
    const firstName =
      user.firstName || user.displayName?.split(' ')[0] || user.displayName;
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-16 md:px-8 md:py-24">
        <p className="font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Administration
        </p>
        <h1 className="mt-3 font-serif text-4xl italic text-foreground md:text-5xl">
          Bonjour {firstName}
        </h1>
        <p className="mt-5 max-w-xl font-barlow text-sm font-light leading-relaxed text-foreground/60">
          Bienvenue sur le panneau d&apos;administration du Petit Saint Thomas.
          Utilisez le menu de navigation pour gérer les menus, la popup, les
          réservations et les disponibilités.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-5 py-16">
      <div className="w-full max-w-md border border-border bg-white p-10 text-center">
        <h1 className="font-serif text-3xl italic text-foreground">
          Administration
        </h1>
        {authFailed && (
          <p className="mt-4 border border-destructive/30 bg-destructive/5 px-4 py-3 font-barlow text-sm text-destructive">
            Authentification échouée. Seules les adresses email
            @lepetitsaintthomas.com sont autorisées.
          </p>
        )}
        <p className="mt-4 font-barlow text-sm font-light leading-relaxed text-foreground/70">
          Connectez-vous avec votre compte Google @lepetitsaintthomas.com pour
          accéder au panneau d&apos;administration.
        </p>
        <button
          type="button"
          onClick={login}
          className="mt-6 inline-flex w-full items-center justify-center gap-2.5 border border-primary bg-primary px-6 py-3 font-barlow text-xs font-semibold uppercase tracking-[0.16em] text-white transition-colors hover:bg-transparent hover:text-primary"
        >
          <GoogleMark />
          Se connecter avec Google
        </button>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <AdminHome />
    </Suspense>
  );
}
