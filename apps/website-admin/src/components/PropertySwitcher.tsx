'use client';

import { Menu } from '@base-ui/react/menu';
import { Check, ChevronDown } from 'lucide-react';
import { PROPERTIES } from '@/lib/property';
import { usePropertyContext } from './PropertyProvider';

/**
 * Sidebar property switcher — a base-ui Menu over the two properties (the same
 * primitive engine behind the app's Button/Switch). Selecting a property
 * persists it via the PropertyProvider; a "coming_soon" property (Le Clos)
 * carries a "Bientôt" tag and, once selected, the shell short-circuits to the
 * ComingSoon panel before any data hook runs.
 */
export function PropertySwitcher() {
  const { property, setProperty } = usePropertyContext();

  return (
    <Menu.Root>
      <Menu.Trigger className="group flex w-full items-center justify-between gap-2 border border-border bg-white px-3 py-2 text-left transition-colors outline-none hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring/30 aria-expanded:border-primary/50">
        <span className="min-w-0">
          <span className="block font-barlow text-[10px] font-semibold uppercase tracking-[0.16em] text-foreground/40">
            Propriété
          </span>
          <span className="mt-0.5 block truncate font-serif text-base italic leading-tight text-foreground">
            {property.shortName}
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-foreground/40 transition-transform group-aria-expanded:rotate-180" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          className="z-[80]"
        >
          <Menu.Popup className="w-max min-w-[var(--anchor-width)] max-w-[calc(100vw-1.5rem)] border border-border bg-white py-1 shadow-lg outline-none">
            {PROPERTIES.map((p) => {
              const selected = p.id === property.id;
              return (
                <Menu.Item
                  key={p.id}
                  onClick={() => setProperty(p.id)}
                  className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 font-barlow text-sm outline-none select-none data-[highlighted]:bg-cream"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Check
                      className={`size-4 shrink-0 ${
                        selected ? 'text-primary' : 'invisible'
                      }`}
                    />
                    <span className="truncate text-foreground">{p.name}</span>
                  </span>
                  {p.status === 'coming_soon' && (
                    <span className="shrink-0 border border-primary/30 bg-primary/5 px-1.5 py-0.5 font-barlow text-[10px] font-semibold uppercase tracking-[0.1em] text-primary">
                      Bientôt
                    </span>
                  )}
                </Menu.Item>
              );
            })}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
