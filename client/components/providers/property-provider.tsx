"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";

const STORAGE_KEY = "movietelle:selected-property:v1";
const ALL = "all";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function emitSelectionChange() {
  for (const listener of listeners) {
    listener();
  }
}

interface PropertyFilterContextValue {
  selectedPropertyId: string;
  setSelectedPropertyId: (id: string) => void;
}

const PropertyFilterContext = createContext<PropertyFilterContextValue | null>(
  null,
);

export function PropertyProvider({ children }: { children: React.ReactNode }) {
  const selectedPropertyId = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(STORAGE_KEY) ?? ALL;
      } catch {
        return ALL;
      }
    },
    () => ALL,
  );

  const setSelectedPropertyId = useCallback((id: string) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, id);
    } catch {}
    emitSelectionChange();
  }, []);

  const value = useMemo(
    () => ({
      selectedPropertyId,
      setSelectedPropertyId,
    }),
    [selectedPropertyId, setSelectedPropertyId],
  );

  return (
    <PropertyFilterContext.Provider value={value}>
      {children}
    </PropertyFilterContext.Provider>
  );
}

export function usePropertyFilter(): PropertyFilterContextValue {
  const context = useContext(PropertyFilterContext);
  if (!context) {
    throw new Error("usePropertyFilter must be used inside PropertyProvider");
  }
  return context;
}
