import type {
  AlertItem,
  BestMovingProduct,
  CourierDateBreakdown,
  CourierSummaryItem,
  CourierSummaryResult,
  DailySectionTotals,
  DamageEntry,
  DateFilter,
  ErpState,
  OfflineSale,
  Party,
  PartyStockSummary,
  Product,
  ProductStockSummary,
  Purchase,
  ReturnEntry,
  Sale,
  StockPeriodSummary,
  StockTotals,
} from '@/types/erp';

function isWithinDateRange(date: string, filter?: DateFilter): boolean {
  if (!filter) return true;
  if (filter.from && date < filter.from) return false;
  if (filter.to && date > filter.to) return false;
  return true;
}

/**
 * Resolves which product SKU an offline sale deducts stock from.
 * Prefers explicit productId; falls back to matching by product name (+ category).
 */
export function resolveOfflineSaleProductId(
  offlineSale: OfflineSale,
  products: Product[],
): string | null {
  if (offlineSale.productId && products.some((p) => p.id === offlineSale.productId)) {
    return offlineSale.productId;
  }
  const targetName = offlineSale.productName.trim().toLowerCase();
  if (!targetName) return null;

  let best: Product | null = null;
  let bestScore = -1;
  for (const p of products) {
    if (p.name.trim().toLowerCase() !== targetName) continue;
    const categoryBonus = p.category === offlineSale.category ? 1_000_000 : 0;
    const score = categoryBonus + p.openingStock;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best ? best.id : null;
}

/**
 * Exact Stock Formula:
 * Current Stock = Opening Stock + Purchased (Stock In) - Sold (Stock Out + Offline Sales)
 *                 + Sales Return (Customer Return) - Purchase Return (Supplier Return) - Damaged
 */
export function calcProductStock(
  product: Product,
  purchases: Purchase[],
  sales: Sale[],
  returns: ReturnEntry[],
  damages: DamageEntry[],
  offlineSales: OfflineSale[] = [],
  allProducts: Product[] = [product],
): ProductStockSummary {
  const opening = product.openingStock;
  let purchased = 0;
  let sold = 0;
  let salesReturned = 0;
  let purchaseReturned = 0;
  let damaged = 0;

  for (const p of purchases) {
    if (p.productId === product.id) purchased += p.quantity;
  }
  for (const s of sales) {
    if (s.productId === product.id) sold += s.quantity;
  }
  for (const o of offlineSales) {
    if (resolveOfflineSaleProductId(o, allProducts) === product.id) {
      sold += o.quantity;
    }
  }
  for (const r of returns) {
    if (r.productId !== product.id) continue;
    if (r.type === 'sales_return') salesReturned += r.quantity;
    else if (r.type === 'purchase_return') purchaseReturned += r.quantity;
  }
  for (const d of damages) {
    if (d.productId === product.id) damaged += d.quantity;
  }

  const currentStock = opening + purchased - sold + salesReturned - purchaseReturned - damaged;
  const isOutOfStock = currentStock <= 0;
  const isLowStock = currentStock <= product.lowStockLimit;

  return {
    productId: product.id,
    opening,
    purchased,
    sold,
    salesReturned,
    purchaseReturned,
    damaged,
    currentStock,
    isLowStock,
    isOutOfStock,
  };
}

/**
 * Aggregate stock totals across all product SKUs.
 */
export function calcStockTotals(state: ErpState): StockTotals {
  let opening = 0;
  let stockIn = 0;
  let stockOut = 0;
  let customerReturns = 0;
  let supplierReturns = 0;
  let damaged = 0;
  let currentStock = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const offlineSales = state.offlineSales ?? [];

  for (const product of state.products) {
    const s = calcProductStock(
      product,
      state.purchases,
      state.sales,
      state.returns,
      state.damages,
      offlineSales,
      state.products,
    );
    opening += s.opening;
    stockIn += s.purchased;
    stockOut += s.sold;
    customerReturns += s.salesReturned;
    supplierReturns += s.purchaseReturned;
    damaged += s.damaged;
    currentStock += s.currentStock;
    if (s.isLowStock) lowStockCount += 1;
    if (s.isOutOfStock) outOfStockCount += 1;
  }

  return {
    totalSkus: state.products.length,
    opening,
    stockIn,
    stockOut,
    customerReturns,
    supplierReturns,
    netReturns: customerReturns - supplierReturns,
    damaged,
    currentStock,
    lowStockCount,
    outOfStockCount,
  };
}

/**
 * Computes pure quantity movement within an optional date range (e.g., Today / Month / Year).
 */
export function calcStockPeriodSummary(
  state: ErpState,
  dateFilter?: DateFilter,
): StockPeriodSummary {
  let stockIn = 0;
  let stockOut = 0;
  let customerReturns = 0;
  let supplierReturns = 0;
  let damaged = 0;

  for (const p of state.purchases) {
    if (isWithinDateRange(p.date, dateFilter)) stockIn += p.quantity;
  }
  for (const s of state.sales) {
    if (isWithinDateRange(s.date, dateFilter)) stockOut += s.quantity;
  }
  for (const o of state.offlineSales ?? []) {
    if (isWithinDateRange(o.date, dateFilter)) stockOut += o.quantity;
  }
  for (const r of state.returns) {
    if (!isWithinDateRange(r.date, dateFilter)) continue;
    if (r.type === 'sales_return') customerReturns += r.quantity;
    else if (r.type === 'purchase_return') supplierReturns += r.quantity;
  }
  for (const d of state.damages) {
    if (isWithinDateRange(d.date, dateFilter)) damaged += d.quantity;
  }

  const netMovement = stockIn - stockOut + customerReturns - supplierReturns - damaged;

  return {
    stockIn,
    stockOut,
    customerReturns,
    supplierReturns,
    damaged,
    netMovement,
  };
}

/**
 * Ranks products by net dispatched units (Stock Out minus Customer Returns) within an optional date range.
 */
export function calcBestMovingProducts(
  state: ErpState,
  dateFilter?: DateFilter,
): BestMovingProduct[] {
  const statsMap = new Map<string, { unitsOut: number; unitsReturned: number }>();

  for (const s of state.sales) {
    if (!isWithinDateRange(s.date, dateFilter)) continue;
    const cur = statsMap.get(s.productId) ?? { unitsOut: 0, unitsReturned: 0 };
    cur.unitsOut += s.quantity;
    statsMap.set(s.productId, cur);
  }

  for (const r of state.returns) {
    if (r.type !== 'sales_return' || !isWithinDateRange(r.date, dateFilter)) continue;
    const cur = statsMap.get(r.productId) ?? { unitsOut: 0, unitsReturned: 0 };
    cur.unitsReturned += r.quantity;
    statsMap.set(r.productId, cur);
  }

  const results: BestMovingProduct[] = [];

  for (const product of state.products) {
    const st = statsMap.get(product.id);
    if (!st || st.unitsOut === 0) continue;
    const netUnitsOut = Math.max(0, st.unitsOut - st.unitsReturned);
    results.push({
      productId: product.id,
      code: product.code,
      name: product.name,
      category: product.category,
      size: product.size,
      color: product.color,
      unitsOut: st.unitsOut,
      unitsReturned: st.unitsReturned,
      netUnitsOut,
    });
  }

  results.sort((a, b) => b.netUnitsOut - a.netUnitsOut || b.unitsOut - a.unitsOut);
  return results;
}

/**
 * Tracks total pieces delivered to a customer (Stock Out) or received from a supplier (Stock In).
 */
export function calcPartyStockSummary(party: Party, state: ErpState): PartyStockSummary {
  let totalTransactions = 0;
  let totalUnits = 0;
  let lastActivityDate: string | null = null;

  const trackDate = (d: string) => {
    if (!lastActivityDate || d > lastActivityDate) {
      lastActivityDate = d;
    }
  };

  if (party.type === 'customer') {
    for (const s of state.sales) {
      if (s.customerId !== party.id) continue;
      totalTransactions += 1;
      totalUnits += s.quantity;
      trackDate(s.date);
    }
  } else {
    for (const p of state.purchases) {
      if (p.supplierId !== party.id) continue;
      totalTransactions += 1;
      totalUnits += p.quantity;
      trackDate(p.date);
    }
  }

  return {
    partyId: party.id,
    totalTransactions,
    totalUnits,
    lastActivityDate,
  };
}

/**
 * Generates pure inventory alerts: Out-of-Stock, Low-Stock, and High-Damage SKUs.
 */
export function calcAlerts(state: ErpState): AlertItem[] {
  const readSet = new Set(state.readNotificationIds);
  const alerts: AlertItem[] = [];

  const offlineSales = state.offlineSales ?? [];

  for (const product of state.products) {
    const stock = calcProductStock(
      product,
      state.purchases,
      state.sales,
      state.returns,
      state.damages,
      offlineSales,
      state.products,
    );

    if (stock.isOutOfStock) {
      const id = `alert-oos-${product.id}`;
      alerts.push({
        id,
        category: 'out_of_stock',
        severity: 'critical',
        title: `Out of Stock: ${product.name} (${product.code})`,
        description: `CN Number ${product.code} has ${stock.currentStock} ${product.unit}(s) remaining — immediate restock required.`,
        targetPage: 'stock',
        entityId: product.id,
        read: readSet.has(id),
      });
    } else if (stock.isLowStock) {
      const id = `alert-stock-${product.id}`;
      alerts.push({
        id,
        category: 'low_stock',
        severity: stock.currentStock <= Math.floor(product.lowStockLimit / 2) ? 'critical' : 'warning',
        title: `Low Stock: ${product.name} (${product.code})`,
        description: `Only ${stock.currentStock} ${product.unit}(s) left — reorder limit is ${product.lowStockLimit}.`,
        targetPage: 'stock',
        entityId: product.id,
        read: readSet.has(id),
      });
    }

    if (stock.damaged >= 3) {
      const id = `alert-damage-${product.id}`;
      alerts.push({
        id,
        category: 'high_damage',
        severity: stock.damaged >= 5 ? 'warning' : 'info',
        title: `Damage Alert: ${product.name} (${product.code})`,
        description: `${stock.damaged} ${product.unit}(s) recorded as damaged/lost on CN Number ${product.code}. Inspect storage & handling.`,
        targetPage: 'stock',
        entityId: product.id,
        read: readSet.has(id),
      });
    }
  }

  const severityRank: Record<AlertItem['severity'], number> = {
    critical: 0,
    warning: 1,
    info: 2,
  };
  alerts.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
  return alerts;
}

/**
 * Summarizes Stock Out dispatches by courier and by (date, courier) within an optional date range.
 */
export function calcCourierSummary(
  state: ErpState,
  dateFilter?: DateFilter,
): CourierSummaryResult {
  const productCodeMap = new Map<string, string>();
  for (const p of state.products) {
    productCodeMap.set(p.id, p.code);
  }

  const courierMap = new Map<string, CourierSummaryItem>();
  const dateCourierMap = new Map<
    string,
    {
      date: string;
      courier: string;
      dispatchCount: number;
      totalUnits: number;
      productQtyByCode: Map<string, number>;
    }
  >();

  let totalDispatchedUnits = 0;
  let totalDispatches = 0;

  for (const sale of state.sales) {
    if (!isWithinDateRange(sale.date, dateFilter)) continue;

    const courier = sale.courier?.trim() || 'Direct Pickup';
    const productCode = productCodeMap.get(sale.productId) ?? sale.productId;

    totalDispatches += 1;
    totalDispatchedUnits += sale.quantity;

    const existingCourier = courierMap.get(courier);
    if (existingCourier) {
      existingCourier.dispatchCount += 1;
      existingCourier.totalUnits += sale.quantity;
      if (!existingCourier.lastDispatchDate || sale.date > existingCourier.lastDispatchDate) {
        existingCourier.lastDispatchDate = sale.date;
      }
    } else {
      courierMap.set(courier, {
        courier,
        dispatchCount: 1,
        totalUnits: sale.quantity,
        lastDispatchDate: sale.date,
      });
    }

    const dcKey = `${sale.date}::${courier}`;
    const existingDC = dateCourierMap.get(dcKey);
    if (existingDC) {
      existingDC.dispatchCount += 1;
      existingDC.totalUnits += sale.quantity;
      existingDC.productQtyByCode.set(
        productCode,
        (existingDC.productQtyByCode.get(productCode) ?? 0) + sale.quantity,
      );
    } else {
      const productQtyByCode = new Map<string, number>();
      productQtyByCode.set(productCode, sale.quantity);
      dateCourierMap.set(dcKey, {
        date: sale.date,
        courier,
        dispatchCount: 1,
        totalUnits: sale.quantity,
        productQtyByCode,
      });
    }
  }

  const byCourier = Array.from(courierMap.values()).sort(
    (a, b) =>
      b.totalUnits - a.totalUnits ||
      b.dispatchCount - a.dispatchCount ||
      a.courier.localeCompare(b.courier),
  );

  const byDateAndCourier: CourierDateBreakdown[] = Array.from(dateCourierMap.values())
    .map((entry) => ({
      date: entry.date,
      courier: entry.courier,
      dispatchCount: entry.dispatchCount,
      totalUnits: entry.totalUnits,
      products: Array.from(entry.productQtyByCode.entries()).map(
        ([code, qty]) => `${code} (${qty})`,
      ),
    }))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.totalUnits - a.totalUnits ||
        a.courier.localeCompare(b.courier),
    );

  return {
    byCourier,
    byDateAndCourier,
    totalDispatchedUnits,
    totalDispatches,
  };
}

/**
 * Computes per-day stock movement totals across Stock In, Stock Out, Customer Returns,
 * Supplier Returns, and Damaged/Lost, along with running closing stock on each date.
 * Returns entries sorted newest date first (descending).
 */
export function calcDailyTotalsByDate(state: ErpState): DailySectionTotals[] {
  const byDate = new Map<string, Omit<DailySectionTotals, 'netMovement' | 'closingStockOnDate'>>();

  const getOrCreate = (date: string) => {
    let entry = byDate.get(date);
    if (!entry) {
      entry = {
        date,
        stockInCount: 0,
        stockInUnits: 0,
        stockOutCount: 0,
        stockOutUnits: 0,
        customerReturnsCount: 0,
        customerReturnsUnits: 0,
        supplierReturnsCount: 0,
        supplierReturnsUnits: 0,
        damagedCount: 0,
        damagedUnits: 0,
      };
      byDate.set(date, entry);
    }
    return entry;
  };

  for (const p of state.purchases) {
    const row = getOrCreate(p.date);
    row.stockInCount += 1;
    row.stockInUnits += p.quantity;
  }

  for (const s of state.sales) {
    const row = getOrCreate(s.date);
    row.stockOutCount += 1;
    row.stockOutUnits += s.quantity;
  }

  for (const o of state.offlineSales ?? []) {
    const row = getOrCreate(o.date);
    row.stockOutCount += 1;
    row.stockOutUnits += o.quantity;
  }

  for (const r of state.returns) {
    const row = getOrCreate(r.date);
    if (r.type === 'sales_return') {
      row.customerReturnsCount += 1;
      row.customerReturnsUnits += r.quantity;
    } else if (r.type === 'purchase_return') {
      row.supplierReturnsCount += 1;
      row.supplierReturnsUnits += r.quantity;
    }
  }

  for (const d of state.damages) {
    const row = getOrCreate(d.date);
    row.damagedCount += 1;
    row.damagedUnits += d.quantity;
  }

  const sortedAsc = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

  let runningStock = 0;
  for (const product of state.products) {
    runningStock += product.openingStock;
  }

  const result: DailySectionTotals[] = sortedAsc.map((row) => {
    const netMovement =
      row.stockInUnits +
      row.customerReturnsUnits -
      row.stockOutUnits -
      row.supplierReturnsUnits -
      row.damagedUnits;
    runningStock += netMovement;
    return {
      ...row,
      netMovement,
      closingStockOnDate: runningStock,
    };
  });

  result.reverse();
  return result;
}
