"use client";

import { Button } from "@lpst/mercurial-design-system/components/ui/button";
import { useState } from "react";
import { authClient } from "@lpst/mercurial-auth/client";
import { GoogleIcon } from "../components/vendor-icons";

export async function beginGoogleSignIn(
  signIn: (input: { provider: "google"; callbackURL: string; errorCallbackURL: string }) => Promise<{ error?: unknown }>,
  callbackURL: string,
): Promise<{ error?: string }> {
  try {
    const result = await signIn({ provider: "google", callbackURL, errorCallbackURL: "/sign-in" });
    if (result?.error) return { error: "La connexion Google n’a pas pu être démarrée." };
    return {};
  } catch {
    return { error: "Connexion impossible. Vérifiez le réseau puis réessayez." };
  }
}

export function SignInButton({ callbackURL }: { callbackURL: string }) {
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string>();

  const startSignIn = async () => {
    setIsPending(true);
    setError(undefined);
    const result = await beginGoogleSignIn((input) => authClient.signIn.social(input), callbackURL);
    if (result.error) {
      setError(result.error);
      setIsPending(false);
    }
  };

  return (
    <div className="grid gap-3">
      <Button
        className="w-full"
        disabled={isPending}
        onClick={() => void startSignIn()}
        type="button"
      >
        <GoogleIcon />
        {isPending ? "Redirection vers Google…" : "Continuer avec Google"}
      </Button>
      {error ? <p className="text-destructive text-sm" role="alert">{error}</p> : null}
    </div>
  );
}
