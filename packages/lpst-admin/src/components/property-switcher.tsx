'use client';

import { Menu } from '@base-ui/react/menu';
import { Check, ChevronDown } from 'lucide-react';

import { PROPERTIES } from '@/lib/property';

import { usePropertyContext } from './property-provider';

/**
 * Sidebar property switcher — a base-ui Menu over the two properties (the same
 * primitive engine behind the app's Button/Switch). Selecting a property
 * persists it via the PropertyProvider; a "coming_soon" property (Le Clos)
 * carries a "Bientôt" tag and, once selected, the shell short-circuits to the
 * ComingSoon panel before any data hook runs.
 */
export const PropertySwitcher = () => {
  const { property, setProperty } = usePropertyContext();

  return (
    <Menu.Root>
      <Menu.Trigger className="group border-border hover:border-primary/50 focus-visible:ring-ring/30 aria-expanded:border-primary/50 flex w-full items-center justify-between gap-2 border bg-white px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2">
        <span className="min-w-0">
          <span className="font-barlow text-foreground/40 block text-[10px] font-semibold tracking-[0.16em] uppercase">
            Propriété
          </span>
          <span className="text-foreground mt-0.5 block truncate font-serif text-base leading-tight italic">
            {property.shortName}
          </span>
        </span>
        <ChevronDown className="text-foreground/40 size-4 shrink-0 transition-transform group-aria-expanded:rotate-180" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          className="z-[80]"
        >
          <Menu.Popup className="border-border w-max max-w-[calc(100vw-1.5rem)] min-w-[var(--anchor-width)] border bg-white py-1 shadow-lg outline-none">
            {PROPERTIES.map((p) => {
              const selected = p.id === property.id;

              return (
                <Menu.Item
                  key={p.id}
                  onClick={() => setProperty(p.id)}
                  className="font-barlow data-[highlighted]:bg-cream flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 text-sm outline-none select-none"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Check
                      className={`size-4 shrink-0 ${
                        selected ? 'text-primary' : 'invisible'
                      }`}
                    />
                    <span className="text-foreground truncate">{p.name}</span>
                  </span>
                  {p.status === 'coming_soon' && (
                    <span className="border-primary/30 bg-primary/5 font-barlow text-primary shrink-0 border px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.1em] uppercase">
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
};
