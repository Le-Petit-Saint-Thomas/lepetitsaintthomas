'use client';

import { useGoogleAuth } from 'lpst-api-hooks/auth';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

const GoogleMark = () => (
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

const AdminHome = () => {
  const {
    user,
    isAuthenticated,
    isLoading,
    login,
    loginWithPasskey,
    registerPasskey,
  } = useGoogleAuth();

  const params = useSearchParams();
  const authFailed = params?.get('error') === 'auth_failed';

  // What the last passkey attempt did, said under its button.
  const [passkey, setPasskey] = useState<'idle' | 'added' | 'failed'>('idle');

  const signInWithPasskey = async () => {
    setPasskey((await loginWithPasskey()) ? 'idle' : 'failed');
  };

  const addPasskey = async () => {
    setPasskey((await registerPasskey()) ? 'added' : 'failed');
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <output
          className="border-primary/30 border-t-primary size-9 animate-spin rounded-full border-2"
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
        <p className="font-barlow text-primary text-xs font-semibold tracking-[0.18em] uppercase">
          Administration
        </p>
        <h1 className="text-foreground mt-3 font-serif text-4xl italic md:text-5xl">
          Bonjour {firstName}
        </h1>
        <p className="font-barlow text-foreground/60 mt-5 max-w-xl text-sm leading-relaxed font-light">
          Bienvenue sur le panneau d&apos;administration du Petit Saint Thomas.
          Utilisez le menu de navigation pour gérer les menus, la popup, les
          réservations, les disponibilités et suivre les ventes de bons cadeaux.
        </p>
        <div className="border-border mt-10 max-w-xl border bg-white p-6">
          <h2 className="font-barlow text-foreground text-xs font-semibold tracking-[0.14em] uppercase">
            Clé d&apos;accès
          </h2>
          <p className="font-barlow text-foreground/60 mt-2 text-sm leading-relaxed font-light">
            Enregistrez une clé d&apos;accès sur cet appareil pour vous
            connecter avec votre empreinte, votre visage ou votre code, sans
            repasser par Google.
          </p>
          <button
            type="button"
            onClick={addPasskey}
            className="border-border font-barlow text-foreground/70 hover:border-primary hover:text-primary mt-4 border px-4 py-2 text-xs font-semibold tracking-[0.14em] uppercase transition-colors"
          >
            Ajouter une clé d&apos;accès
          </button>
          <p aria-live="polite" className="font-barlow mt-3 text-sm">
            {passkey === 'added' && (
              <span className="text-foreground/70">
                Clé d&apos;accès enregistrée sur cet appareil.
              </span>
            )}
            {passkey === 'failed' && (
              <span className="text-destructive">
                La clé d&apos;accès n&apos;a pas pu être enregistrée.
              </span>
            )}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-5 py-16">
      <div className="border-border w-full max-w-md border bg-white p-10 text-center">
        <h1 className="text-foreground font-serif text-3xl italic">
          Administration
        </h1>
        {authFailed && (
          <p className="border-destructive/30 bg-destructive/5 font-barlow text-destructive mt-4 border px-4 py-3 text-sm">
            Authentification échouée. Seules les adresses email
            @lepetitsaintthomas.com sont autorisées.
          </p>
        )}
        <p className="font-barlow text-foreground/70 mt-4 text-sm leading-relaxed font-light">
          Connectez-vous avec votre compte Google @lepetitsaintthomas.com pour
          accéder au panneau d&apos;administration.
        </p>
        <button
          type="button"
          onClick={login}
          className="border-primary bg-primary font-barlow hover:text-primary mt-6 inline-flex w-full items-center justify-center gap-2.5 border px-6 py-3 text-xs font-semibold tracking-[0.16em] text-white uppercase transition-colors hover:bg-transparent"
        >
          <GoogleMark />
          Se connecter avec Google
        </button>
        <button
          type="button"
          onClick={signInWithPasskey}
          className="border-border font-barlow text-foreground/70 hover:border-primary hover:text-primary mt-3 inline-flex w-full items-center justify-center border px-6 py-3 text-xs font-semibold tracking-[0.16em] uppercase transition-colors"
        >
          Utiliser une clé d&apos;accès
        </button>
        <p
          aria-live="polite"
          className="font-barlow text-destructive mt-3 text-sm"
        >
          {passkey === 'failed' &&
            "La connexion par clé d'accès a échoué. Connectez-vous avec Google, puis enregistrez une clé sur cet appareil."}
        </p>
      </div>
    </div>
  );
};

const AdminPage = () => (
  <Suspense fallback={null}>
    <AdminHome />
  </Suspense>
);

export default AdminPage;
