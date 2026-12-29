import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { createSeedState } from '@/data/seed';
import { getFirebaseDb } from '@/lib/firebase';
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
  OfflineSale,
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
const FIRESTORE_COLLECTION = 'erp';
const FIRESTORE_DOC_ID = 'main';

function normalizeErpState(parsed: Partial<ErpState>): ErpState | null {
  if (!parsed || typeof parsed !== 'object' || !parsed.company || !Array.isArray(parsed.products)) {
    return null;
  }
  const migratedProducts = parsed.products.map((p) => {
    const name =
      p.name === 'Gabardine Pant'
        ? 'Local Pant'
        : p.name === 'Polo T-Shirt'
          ? 'Polo'
          : p.name;
    return { ...p, name, unit: p.unit ?? 'piece' };
  });
  return {
    ...createSeedState(),
    ...parsed,
    currentRole: 'owner',
    products: migratedProducts,
    offlineSales: Array.isArray(parsed.offlineSales) ? parsed.offlineSales : [],
  };
}

function saveToLocalStorage(next: ErpState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

async function saveToFirestore(next: ErpState) {
  const db = getFirebaseDb();
  if (!db) return;
  try {
    const payload = JSON.parse(JSON.stringify(next)) as ErpState;
    await setDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID), payload);
  } catch (err) {
    console.error('Failed to save ERP state to Firestore:', err);
  }
}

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
  addOfflineSale: (input: Omit<OfflineSale, 'id'>) => OfflineSale;
  deleteOfflineSale: (id: string) => void;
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
  const remoteReadyRef = useRef(false);
  const lastRemoteJsonRef = useRef<string | null>(null);

  // Hydrate safely on client from localStorage, then sync in real time with Cloud Firestore
  useEffect(() => {
    let initialState = createSeedState();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const normalized = normalizeErpState(JSON.parse(raw) as Partial<ErpState>);
        if (normalized) {
          initialState = normalized;
          setState(normalized);
        }
      }
    } catch {
      // Ignore corrupt localStorage and fall back to seed state
    } finally {
      skipNextSaveRef.current = false;
      setHydrated(true);
    }

    const db = getFirebaseDb();
    if (!db) return;

    const docRef = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    const unsubscribe = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const normalized = normalizeErpState(snap.data() as Partial<ErpState>);
          if (normalized) {
            remoteReadyRef.current = true;
            lastRemoteJsonRef.current = JSON.stringify(normalized);
            setState(normalized);
            saveToLocalStorage(normalized);
          }
        } else if (!snap.metadata.fromCache) {
          // Seed Firestore only when the server confirms the document does not exist yet
          remoteReadyRef.current = true;
          lastRemoteJsonRef.current = JSON.stringify(initialState);
          void saveToFirestore(initialState);
        }
      },
      (err) => {
        console.error('Firestore sync error:', err);
      },
    );

    return () => unsubscribe();
  }, []);

  // Persist changes to localStorage and Cloud Firestore on client
  useEffect(() => {
    if (!hydrated || skipNextSaveRef.current) return;
    saveToLocalStorage(state);
    if (!remoteReadyRef.current) return;
    const json = JSON.stringify(state);
    if (json === lastRemoteJsonRef.current) return;
    lastRemoteJsonRef.current = json;
    void saveToFirestore(state);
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
    const created: Product = {
      ...input,
      createdAt: input.createdAt ?? new Date().toISOString(),
      id: createId('prod'),
    };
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
    const created: Purchase = {
      ...input,
      createdAt: input.createdAt ?? new Date().toISOString(),
      id: createId('pur'),
    };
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
    const created: Sale = {
      ...input,
      createdAt: input.createdAt ?? new Date().toISOString(),
      id: createId('sal'),
    };
    setState((prev) => ({ ...prev, sales: [created, ...prev.sales] }));
    return created;
  }, []);

  const deleteSale = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => s.id !== id),
    }));
  }, []);

  const addOfflineSale = useCallback((input: Omit<OfflineSale, 'id'>): OfflineSale => {
    const created: OfflineSale = {
      ...input,
      createdAt: input.createdAt ?? new Date().toISOString(),
      id: createId('off'),
    };
    setState((prev) => ({
      ...prev,
      offlineSales: [created, ...(prev.offlineSales ?? [])],
    }));
    return created;
  }, []);

  const deleteOfflineSale = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      offlineSales: (prev.offlineSales ?? []).filter((o) => o.id !== id),
    }));
  }, []);

  const addReturn = useCallback((input: Omit<ReturnEntry, 'id'>): ReturnEntry => {
    const created: ReturnEntry = {
      ...input,
      createdAt: input.createdAt ?? new Date().toISOString(),
      id: createId('ret'),
    };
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
    const created: DamageEntry = {
      ...input,
      createdAt: input.createdAt ?? new Date().toISOString(),
      id: createId('dmg'),
    };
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
    saveToLocalStorage(fresh);
  }, []);

  const resetAllData = useCallback(() => {
    setState((prev) => {
      const cleared: ErpState = {
        ...prev,
        currentRole: 'owner',
        products: [],
        purchases: [],
        sales: [],
        offlineSales: [],
        returns: [],
        damages: [],
        parties: [],
        readNotificationIds: [],
      };
      saveToLocalStorage(cleared);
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
    const offlineSales = state.offlineSales ?? [];
    for (const product of state.products) {
      map[product.id] = calcProductStock(
        product,
        state.purchases,
        state.sales,
        state.returns,
        state.damages,
        offlineSales,
        state.products,
      );
    }
    return map;
  }, [
    state.products,
    state.purchases,
    state.sales,
    state.offlineSales,
    state.returns,
    state.damages,
  ]);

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
      addOfflineSale,
      deleteOfflineSale,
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
      addOfflineSale,
      deleteOfflineSale,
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
