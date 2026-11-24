'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { DEFAULT_PROPERTY_ID, PROPERTIES } from '@/lib/property';
import type { Property } from '@/lib/property';

const STORAGE_KEY = 'lpst-admin:property';

interface PropertyContextValue {
  property: Property;
  setProperty: (id: string) => void;
}

const PropertyContext = createContext<PropertyContextValue | undefined>(
  undefined
);

/**
 * Holds the selected property, persisted to localStorage so it survives a
 * reload (defaults to LPST). Hydration reads localStorage after mount to avoid
 * an SSR/client mismatch — the first paint is always the default, then the
 * stored choice is applied.
 */
export const PropertyProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [propertyId, setPropertyId] = useState(DEFAULT_PROPERTY_ID);

  useEffect(() => {
    // Read the persisted choice AFTER mount: rendering the default on both the
    // server and the first client render avoids a hydration mismatch, so this
    // setState-in-effect is intentional (not the cascading-render smell the
    // rule targets).
    const stored = window.localStorage.getItem(STORAGE_KEY);

    if (stored && PROPERTIES.some((p) => p.id === stored)) {
      // oxlint-disable-next-line react/set-state-in-effect
      setPropertyId(stored);
    }
  }, []);

  const setProperty = useCallback((id: string) => {
    setPropertyId(id);
    window.localStorage.setItem(STORAGE_KEY, id);
  }, []);

  const property = PROPERTIES.find((p) => p.id === propertyId) ?? PROPERTIES[0];

  const context = useMemo(
    () => ({ property, setProperty }),
    [property, setProperty]
  );

  return (
    <PropertyContext.Provider value={context}>
      {children}
    </PropertyContext.Provider>
  );
};

export const usePropertyContext = (): PropertyContextValue => {
  const ctx = useContext(PropertyContext);

  if (!ctx) {
    throw new Error(
      'usePropertyContext must be used within a PropertyProvider'
    );
  }

  return ctx;
};
