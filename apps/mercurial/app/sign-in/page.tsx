import { getSession } from "@lpst/mercurial-auth/server";
import { redirect } from "next/navigation";
import { BrandLockup } from "../components/brand";
import { SignInButton } from "./sign-in-button";

export const dynamic = "force-dynamic";

interface SignInPageProperties {
  readonly searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate?.trim() || undefined;
}

function safeCallbackURL(value: string | string[] | undefined): string {
  const candidate = firstParam(value);
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//") || /[\\\u0000-\u0020]/.test(candidate)) {
    return "/";
  }
  const parsed = new URL(candidate, "https://mercurial.invalid");
  if (parsed.origin !== "https://mercurial.invalid" || /^\/sign-in(?:\/|$)/.test(parsed.pathname)) return "/";
  parsed.searchParams.delete("neon_auth_session_verifier");
  return `${parsed.pathname}${parsed.search}`;
}

function signInFailureMessage(params: Record<string, string | string[] | undefined>): string | undefined {
  const explicit = firstParam(params.error);
  const callback = firstParam(params.callbackURL) ?? "";
  const nested = callback.includes("error=")
    ? new URLSearchParams(callback.slice(callback.indexOf("?") + 1)).get("error")
    : undefined;
  if (!explicit && !nested) return undefined;
  return "La connexion Google a échoué. Réessayez, ou vérifiez que l’adresse est bien @lepetitsaintthomas.com.";
}

export default async function SignInPage({
  searchParams,
}: SignInPageProperties) {
  if (await getSession()) redirect("/");
  const params = await searchParams;
  const callbackURL = safeCallbackURL(params.callbackURL);
  const failure = signInFailureMessage(params);

  return (
    <main className="bg-background flex min-h-dvh items-center justify-center p-6">
      <section aria-labelledby="sign-in-title" className="bg-card w-full max-w-md rounded-xl border p-8 shadow-sm">
        <div className="mb-8">
          <BrandLockup />
        </div>
        <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wider uppercase">Espace privé</p>
        <h1 className="mb-3 text-2xl font-semibold tracking-tight" id="sign-in-title">
          Connexion à Mercurial
        </h1>
        <p className="text-muted-foreground mb-6 text-sm leading-relaxed">
          Utilisez votre compte Google professionnel pour accéder aux factures,
          à la mercuriale et à l&apos;inventaire.
        </p>
        {failure ? <p className="text-destructive mb-4 text-sm" role="alert">{failure}</p> : null}
        <SignInButton callbackURL={callbackURL} />
        <p className="text-muted-foreground mt-6 text-center text-xs leading-relaxed">
          Accès réservé aux adresses vérifiées en @lepetitsaintthomas.com.
        </p>
        <p className="text-muted-foreground mt-3 text-center text-xs">
          <a href="https://lepetitsaintthomas.com/mentions-legales" target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            Politique de confidentialité
          </a>
        </p>
      </section>
    </main>
  );
}
