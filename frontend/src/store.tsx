import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api/client";
import type { Item, Store, Vendor } from "./api/types";

const DEFAULT_CATEGORIES = [
  "Tablet",
  "Capsule",
  "Syrup",
  "Injection",
  "Ointment",
  "Drops",
  "Inhaler",
];

function loadCategories(): string[] {
  try {
    const raw = localStorage.getItem("hospai_categories");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CATEGORIES;
}

interface Ref {
  stores: Store[];
  vendors: Vendor[];
  items: Item[];
  categories: string[];
  updateCategories: (next: string[]) => void;
  itemById: (id: number) => Item | undefined;
  storeOfType: (t: Store["store_type"]) => Store | undefined;
  reload: () => Promise<void>;
  loading: boolean;
}

const Ctx = createContext<Ref | null>(null);

export function RefProvider({ children }: { children: ReactNode }) {
  const [stores, setStores] = useState<Store[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<string[]>(loadCategories);
  const [loading, setLoading] = useState(true);

  const updateCategories = useCallback((next: string[]) => {
    setCategories(next);
    try {
      localStorage.setItem("hospai_categories", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }, []);

  const reload = useCallback(async () => {
    const [s, v, i] = await Promise.all([api.stores(), api.vendors(), api.items()]);
    setStores(s);
    setVendors(v);
    setItems(i);
    setLoading(false);
  }, []);

  useEffect(() => {
    reload().catch(() => setLoading(false));
  }, [reload]);

  const value = useMemo<Ref>(
    () => ({
      stores, vendors, items, categories, updateCategories, loading, reload,
      itemById: (id) => items.find((x) => x.id === id),
      storeOfType: (t) => stores.find((x) => x.store_type === t),
    }),
    [stores, vendors, items, categories, updateCategories, loading, reload],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRef_(): Ref {
  const v = useContext(Ctx);
  if (!v) throw new Error("RefProvider missing");
  return v;
}
