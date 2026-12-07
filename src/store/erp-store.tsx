import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createSeedState } from '@/data/seed';
import {
  calcAlerts,
  calcPartyStockSummary,
  calcProductStock,
  calcStockTotals,
} from '@/lib/calculations';
import type {
  AlertItem,
  CompanySetup,
  DamageEntry,
  ErpState,
  Party,
  PartyStockSummary,
  Product,
  ProductStockSummary,
  Purchase,
  ReturnEntry,
  Role,
  Sale,
  StockTotals,
} from '@/types/erp';

const STORAGE_KEY = 'srth_stock_v1';

function createId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface ErpContextValue {
  state: ErpState;
  hydrated: boolean;
  // Derived selectors
  stockTotals: StockTotals;
  alerts: AlertItem[];
  unreadAlertCount: number;
  stockByProductId: Record<string, ProductStockSummary>;
  partyStatsById: Record<string, PartyStockSummary>;
  // Actions
  updateCompany: (patch: Partial<CompanySetup>) => void;
  setRole: (role: Role) => void;
  addProduct: (input: Omit<Product, 'id'>) => Product;
  updateProduct: (id: string, patch: Partial<Omit<Product, 'id'>>) => void;
  deleteProduct: (id: string) => void;
  addPurchase: (input: Omit<Purchase, 'id'>) => Purchase;
  deletePurchase: (id: string) => void;
  addSale: (input: Omit<Sale, 'id'>) => Sale;
  deleteSale: (id: string) => void;
  addReturn: (input: Omit<ReturnEntry, 'id'>) => ReturnEntry;
  deleteReturn: (id: string) => void;
  addDamage: (input: Omit<DamageEntry, 'id'>) => DamageEntry;
  deleteDamage: (id: string) => void;
  addParty: (input: Omit<Party, 'id'>) => Party;
  updateParty: (id: string, patch: Partial<Omit<Party, 'id'>>) => void;
  markNotificationRead: (alertId: string) => void;
  markAllNotificationsRead: () => void;
  resetDemoData: () => void;
  resetAllData: () => void;
}

const ErpContext = createContext<ErpContextValue | null>(null);

export function ErpProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<ErpState>(() => createSeedState());
  const [hydrated, setHydrated] = useState(false);
  const skipNextSaveRef = useRef(true);

  // Hydrate safely on client only
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ErpState>;
        if (parsed && typeof parsed === 'object' && parsed.company && Array.isArray(parsed.products)) {
          const migratedProducts = parsed.products.map((p) => {
            const name =
              p.name === 'Gabardine Pant'
                ? 'Local Pant'
                : p.name === 'Polo T-Shirt'
                  ? 'Polo'
                  : p.name;
            return { ...p, name, unit: p.unit ?? 'piece' };
          });
          setState({
            ...createSeedState(),
            ...parsed,
            currentRole: 'owner',
            products: migratedProducts,
          });
        }
      }
    } catch {
      // Ignore corrupt localStorage and fall back to seed state
    } finally {
      skipNextSaveRef.current = false;
      setHydrated(true);
    }
  }, []);

  // Persist changes to localStorage on client
  useEffect(() => {
    if (!hydrated || skipNextSaveRef.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state, hydrated]);

  const updateCompany = useCallback((patch: Partial<CompanySetup>) => {
    setState((prev) => ({
      ...prev,
      company: { ...prev.company, ...patch },
    }));
  }, []);

  const setRole = useCallback((role: Role) => {
    setState((prev) => ({ ...prev, currentRole: role }));
  }, []);

  const addProduct = useCallback((input: Omit<Product, 'id'>): Product => {
    const created: Product = { ...input, id: createId('prod') };
    setState((prev) => ({ ...prev, products: [created, ...prev.products] }));
    return created;
  }, []);

  const updateProduct = useCallback((id: string, patch: Partial<Omit<Product, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const deleteProduct = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
      purchases: prev.purchases.filter((pur) => pur.productId !== id),
      sales: prev.sales.filter((sal) => sal.productId !== id),
      returns: prev.returns.filter((ret) => ret.productId !== id),
      damages: prev.damages.filter((dmg) => dmg.productId !== id),
    }));
  }, []);

  const addPurchase = useCallback((input: Omit<Purchase, 'id'>): Purchase => {
    const created: Purchase = { ...input, id: createId('pur') };
    setState((prev) => ({ ...prev, purchases: [created, ...prev.purchases] }));
    return created;
  }, []);

  const deletePurchase = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      purchases: prev.purchases.filter((p) => p.id !== id),
    }));
  }, []);

  const addSale = useCallback((input: Omit<Sale, 'id'>): Sale => {
    const created: Sale = { ...input, id: createId('sal') };
    setState((prev) => ({ ...prev, sales: [created, ...prev.sales] }));
    return created;
  }, []);

  const deleteSale = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => s.id !== id),
    }));
  }, []);

  const addReturn = useCallback((input: Omit<ReturnEntry, 'id'>): ReturnEntry => {
    const created: ReturnEntry = { ...input, id: createId('ret') };
    setState((prev) => ({ ...prev, returns: [created, ...prev.returns] }));
    return created;
  }, []);

  const deleteReturn = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      returns: prev.returns.filter((r) => r.id !== id),
    }));
  }, []);

  const addDamage = useCallback((input: Omit<DamageEntry, 'id'>): DamageEntry => {
    const created: DamageEntry = { ...input, id: createId('dmg') };
    setState((prev) => ({ ...prev, damages: [created, ...prev.damages] }));
    return created;
  }, []);

  const deleteDamage = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      damages: prev.damages.filter((d) => d.id !== id),
    }));
  }, []);

  const addParty = useCallback((input: Omit<Party, 'id'>): Party => {
    const created: Party = {
      ...input,
      id: createId(input.type === 'customer' ? 'cust' : 'sup'),
    };
    setState((prev) => ({ ...prev, parties: [created, ...prev.parties] }));
    return created;
  }, []);

  const updateParty = useCallback((id: string, patch: Partial<Omit<Party, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      parties: prev.parties.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  }, []);

  const markNotificationRead = useCallback((alertId: string) => {
    setState((prev) => {
      if (prev.readNotificationIds.includes(alertId)) return prev;
      return {
        ...prev,
        readNotificationIds: [...prev.readNotificationIds, alertId],
      };
    });
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => {
      const allIds = calcAlerts(prev).map((a) => a.id);
      const merged = Array.from(new Set([...prev.readNotificationIds, ...allIds]));
      return { ...prev, readNotificationIds: merged };
    });
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createSeedState();
    setState(fresh);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const resetAllData = useCallback(() => {
    setState((prev) => {
      const cleared: ErpState = {
        ...prev,
        currentRole: 'owner',
        products: [],
        purchases: [],
        sales: [],
        returns: [],
        damages: [],
        parties: [],
        readNotificationIds: [],
      };
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cleared));
        } catch {
          // Ignore storage errors
        }
      }
      return cleared;
    });
  }, []);

  const stockTotals = useMemo(() => calcStockTotals(state), [state]);
  const alerts = useMemo(() => calcAlerts(state), [state]);
  const unreadAlertCount = useMemo(
    () => alerts.filter((a) => !a.read).length,
    [alerts],
  );

  const stockByProductId = useMemo(() => {
    const map: Record<string, ProductStockSummary> = {};
    for (const product of state.products) {
      map[product.id] = calcProductStock(
        product,
        state.purchases,
        state.sales,
        state.returns,
        state.damages,
      );
    }
    return map;
  }, [state.products, state.purchases, state.sales, state.returns, state.damages]);

  const partyStatsById = useMemo(() => {
    const map: Record<string, PartyStockSummary> = {};
    for (const party of state.parties) {
      map[party.id] = calcPartyStockSummary(party, state);
    }
    return map;
  }, [state]);

  const value = useMemo<ErpContextValue>(
    () => ({
      state,
      hydrated,
      stockTotals,
      alerts,
      unreadAlertCount,
      stockByProductId,
      partyStatsById,
      updateCompany,
      setRole,
      addProduct,
      updateProduct,
      deleteProduct,
      addPurchase,
      deletePurchase,
      addSale,
      deleteSale,
      addReturn,
      deleteReturn,
      addDamage,
      deleteDamage,
      addParty,
      updateParty,
      markNotificationRead,
      markAllNotificationsRead,
      resetDemoData,
      resetAllData,
    }),
    [
      state,
      hydrated,
      stockTotals,
      alerts,
      unreadAlertCount,
      stockByProductId,
      partyStatsById,
      updateCompany,
      setRole,
      addProduct,
      updateProduct,
      deleteProduct,
      addPurchase,
      deletePurchase,
      addSale,
      deleteSale,
      addReturn,
      deleteReturn,
      addDamage,
      deleteDamage,
      addParty,
      updateParty,
      markNotificationRead,
      markAllNotificationsRead,
      resetDemoData,
      resetAllData,
    ],
  );

  return <ErpContext.Provider value={value}>{children}</ErpContext.Provider>;
}

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) {
    throw new Error('useErp must be used within an ErpProvider');
  }
  return ctx;
}
