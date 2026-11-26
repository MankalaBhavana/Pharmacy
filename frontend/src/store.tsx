import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api/client";
import type { Item, Store, Vendor } from "./api/types";

interface Ref {
  stores: Store[];
  vendors: Vendor[];
  items: Item[];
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
  const [loading, setLoading] = useState(true);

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
      stores, vendors, items, loading, reload,
      itemById: (id) => items.find((x) => x.id === id),
      storeOfType: (t) => stores.find((x) => x.store_type === t),
    }),
    [stores, vendors, items, loading, reload],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRef_(): Ref {
  const v = useContext(Ctx);
  if (!v) throw new Error("RefProvider missing");
  return v;
}
