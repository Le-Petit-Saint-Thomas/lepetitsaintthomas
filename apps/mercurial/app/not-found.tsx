import { BrandLockup } from "./components/brand";

export default function NotFound() {
  return (
    <main className="bg-background flex min-h-dvh items-center justify-center p-6">
      <section aria-labelledby="not-found-title" className="bg-card w-full max-w-md rounded-xl border p-8 shadow-sm">
        <div className="mb-8">
          <BrandLockup />
        </div>
        <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wider uppercase">Erreur 404</p>
        <h1 className="mb-3 text-2xl font-semibold tracking-tight" id="not-found-title">
          Page introuvable
        </h1>
        <p className="text-muted-foreground mb-6 text-sm leading-relaxed">
          Cette adresse n&apos;existe pas dans le suivi. Revenez à l&apos;accueil
          pour ouvrir les factures, la mercuriale ou l&apos;inventaire.
        </p>
        <p className="grid">
          <a className="button primary" href="/">
            Retour à l&apos;accueil
          </a>
        </p>
      </section>
    </main>
  );
}
