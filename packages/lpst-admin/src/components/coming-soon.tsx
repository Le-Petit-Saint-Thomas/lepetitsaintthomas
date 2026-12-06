'use client';

import { PROPERTIES } from '@/lib/property';

import { usePropertyContext } from './property-provider';

/**
 * Calm placeholder shown when a "coming_soon" property (Le Clos) is selected.
 * The shell renders this instead of the section content, so no data hook runs
 * for a property that has no backend yet.
 */
export const ComingSoon = () => {
  const { property, setProperty } = usePropertyContext();
  const lpst = PROPERTIES.find((p) => p.status === 'live');

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-5 py-16 text-center">
      <span className="border-primary/30 bg-primary/5 font-barlow text-primary border px-2.5 py-1 text-[11px] font-semibold tracking-[0.16em] uppercase">
        Bientôt disponible
      </span>
      <h1 className="text-foreground mt-6 font-serif text-4xl italic md:text-5xl">
        {property.name}
      </h1>
      <p className="font-barlow text-foreground/60 mt-5 max-w-md text-sm leading-relaxed font-light">
        La gestion de cette propriété arrivera prochainement.
      </p>
      {lpst && (
        <button
          type="button"
          onClick={() => setProperty(lpst.id)}
          className="border-primary font-barlow text-primary hover:bg-primary mt-8 inline-flex items-center gap-2 border px-5 py-2.5 text-xs font-semibold tracking-[0.16em] uppercase transition-colors hover:text-white"
        >
          Revenir à {lpst.shortName}
        </button>
      )}
    </div>
  );
};
