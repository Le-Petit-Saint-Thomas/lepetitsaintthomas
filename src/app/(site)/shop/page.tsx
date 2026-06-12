import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = {
  title: "Boutique",
  description: "La boutique du Petit Saint Thomas : retrouvez nos produits et bons cadeaux.",
  // Placeholder page (no real content yet) — keep it out of search results.
  robots: { index: false, follow: true },
};

export default function ShopPage() {
  return (
    <>
      <PageHeader title="Boutique" />
      <section className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 px-5 py-24 text-center">
        <p className="font-serif text-2xl italic text-foreground/80">
          Notre boutique arrive bientôt.
        </p>
        <p className="font-barlow text-[15px] font-light leading-relaxed text-foreground/70">
          En attendant, offrez une expérience gastronomique avec nos bons
          cadeaux.
        </p>
        <Link
          href="/offer"
          className="inline-flex items-center justify-center border border-primary bg-primary px-7 py-3.5 font-barlow text-xs font-semibold uppercase tracking-[0.18em] text-white transition-colors duration-300 hover:bg-transparent hover:text-primary"
        >
          Voir les bons cadeaux
        </Link>
      </section>
    </>
  );
}
