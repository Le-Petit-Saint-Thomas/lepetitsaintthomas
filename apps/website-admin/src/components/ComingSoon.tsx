"use client";

import { PROPERTIES } from "@/lib/property";
import { usePropertyContext } from "./PropertyProvider";

/**
 * Calm placeholder shown when a "coming_soon" property (Le Clos) is selected.
 * The shell renders this instead of the section content, so no data hook runs
 * for a property that has no backend yet.
 */
export function ComingSoon() {
  const { property, setProperty } = usePropertyContext();
  const lpst = PROPERTIES.find((p) => p.status === "live");

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-5 py-16 text-center">
      <span className="border border-primary/30 bg-primary/5 px-2.5 py-1 font-barlow text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
        Bientôt disponible
      </span>
      <h1 className="mt-6 font-serif text-4xl italic text-foreground md:text-5xl">
        {property.name}
      </h1>
      <p className="mt-5 max-w-md font-barlow text-sm font-light leading-relaxed text-foreground/60">
        La gestion de cette propriété arrivera prochainement.
      </p>
      {lpst && (
        <button
          type="button"
          onClick={() => setProperty(lpst.id)}
          className="mt-8 inline-flex items-center gap-2 border border-primary px-5 py-2.5 font-barlow text-xs font-semibold uppercase tracking-[0.16em] text-primary transition-colors hover:bg-primary hover:text-white"
        >
          Revenir à {lpst.shortName}
        </button>
      )}
    </div>
  );
}
