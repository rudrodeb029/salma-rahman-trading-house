import { describe, expect, it } from 'vitest';
import { createSeedState } from '@/data/seed';
import {
  calcAlerts,
  calcBestMovingProducts,
  calcCourierSummary,
  calcDailyTotalsByDate,
  calcPartyStockSummary,
  calcProductStock,
  calcStockPeriodSummary,
  calcStockTotals,
} from '@/lib/calculations';
import { canAccessPage, canMutate, getAllowedPages, getRoleMeta } from '@/lib/rbac';
import { COURIER_PRESETS, type ErpState, type Product } from '@/types/erp';

function createEmptyState(): ErpState {
  return {
    company: {
      name: 'Salma Rahman',
      tagline: 'Trading House',
      logoText: 'SRTH',
      logoDataUrl: '/company-logo.png',
      address: 'Dhaka',
      phone: '01700000000',
    },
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
}

describe('Pure Product & Stock Calculations', () => {
  it('calcProductStock computes Opening + Stock In - Stock Out + Customer Return - Supplier Return - Damaged', () => {
    const product: Product = {
      id: 'p1',
      code: 'TS-01',
      name: 'T-Shirt',
      category: 'T-Shirt',
      brand: 'SR',
      size: 'L',
      color: 'Black',
      unit: 'piece',
      lowStockLimit: 20,
      openingStock: 50,
    };

    const result = calcProductStock(
      product,
      [
        {
          id: 'pur1',
          date: '2026-11-01',
          billNo: 'IN-1',
          supplierId: 's1',
          productId: 'p1',
          quantity: 40,
        },
      ],
      [
        {
          id: 'sal1',
          date: '2026-11-05',
          invoiceNo: 'OUT-1',
          customerId: 'c1',
          productId: 'p1',
          quantity: 65,
          salesperson: 'Tanvir',
        },
      ],
      [
        {
          id: 'ret1',
          date: '2026-11-06',
          type: 'sales_return',
          originalRef: 'OUT-1',
          productId: 'p1',
          quantity: 5,
          reason: 'Size issue',
        },
        {
          id: 'ret2',
          date: '2026-11-07',
          type: 'purchase_return',
          originalRef: 'IN-1',
          productId: 'p1',
          quantity: 8,
          reason: 'Defect',
        },
      ],
      [
        {
          id: 'dmg1',
          date: '2026-11-08',
          productId: 'p1',
          quantity: 4,
          reason: 'Tear',
        },
      ],
    );

    // 50 + 40 - 65 + 5 - 8 - 4 = 18
    expect(result.currentStock).toBe(18);
    expect(result.isLowStock).toBe(true); // 18 <= 20
    expect(result.isOutOfStock).toBe(false);
    expect(result.opening).toBe(50);
    expect(result.purchased).toBe(40);
    expect(result.sold).toBe(65);
    expect(result.salesReturned).toBe(5);
    expect(result.purchaseReturned).toBe(8);
    expect(result.damaged).toBe(4);
  });

  it('calcProductStock flags isOutOfStock when currentStock <= 0', () => {
    const product: Product = {
      id: 'p2',
      code: 'EP-01',
      name: 'Export Pant',
      category: 'Pant',
      brand: 'Export',
      size: '32',
      color: 'Navy',
      unit: 'piece',
      lowStockLimit: 10,
      openingStock: 10,
    };

    const result = calcProductStock(
      product,
      [],
      [
        {
          id: 's1',
          date: '2026-11-10',
          invoiceNo: 'OUT-1',
          customerId: 'c1',
          productId: 'p2',
          quantity: 10,
          salesperson: 'Tanvir',
        },
      ],
      [],
      [],
    );

    expect(result.currentStock).toBe(0);
    expect(result.isOutOfStock).toBe(true);
    expect(result.isLowStock).toBe(true);
  });

  it('calcStockTotals aggregates quantities and alert counts accurately across all SKUs', () => {
    const seed = createSeedState();
    const totals = calcStockTotals(seed);

    expect(totals.totalSkus).toBe(16);
    expect(totals.currentStock).toBe(
      totals.opening +
        totals.stockIn -
        totals.stockOut +
        totals.customerReturns -
        totals.supplierReturns -
        totals.damaged,
    );
    expect(totals.netReturns).toBe(totals.customerReturns - totals.supplierReturns);
    expect(totals.lowStockCount).toBeGreaterThanOrEqual(3);
    expect(totals.outOfStockCount).toBe(0);
  });

  it('calcStockPeriodSummary filters Stock In, Stock Out, Returns, and Damage by date range', () => {
    const seed = createSeedState();
    const nov = calcStockPeriodSummary(seed, { from: '2026-11-01', to: '2026-11-30' });

    expect(nov.stockIn).toBe(220 + 170 + 180 + 200); // 770
    expect(nov.stockOut).toBe(240 + 140 + 18 + 22 + 155 + 170 + 48 + 110 + 32); // 935
    expect(nov.customerReturns).toBe(4);
    expect(nov.supplierReturns).toBe(5);
    expect(nov.damaged).toBe(3);
    expect(nov.netMovement).toBe(nov.stockIn - nov.stockOut + nov.customerReturns - nov.supplierReturns - nov.damaged);
  });

  it('calcBestMovingProducts ranks SKUs by net units out (Stock Out - Customer Returns)', () => {
    const seed = createSeedState();
    const best = calcBestMovingProducts(seed);

    expect(best.length).toBeGreaterThan(5);
    for (let i = 1; i < best.length; i++) {
      const prev = best[i - 1]!;
      const cur = best[i]!;
      expect(prev.netUnitsOut).toBeGreaterThanOrEqual(cur.netUnitsOut);
    }

    const dropBlk = best.find((b) => b.productId === 'p-drop-blk-l');
    expect(dropBlk).toBeDefined();
    expect(dropBlk?.unitsOut).toBe(280 + 240);
    expect(dropBlk?.unitsReturned).toBe(4);
    expect(dropBlk?.netUnitsOut).toBe(516);
  });

  it('calcPartyStockSummary tracks total transactions, total units, and last activity date', () => {
    const seed = createSeedState();
    const cust1 = seed.parties.find((p) => p.id === 'cust-1')!;
    const sup1 = seed.parties.find((p) => p.id === 'sup-1')!;

    const custStats = calcPartyStockSummary(cust1, seed);
    expect(custStats.totalTransactions).toBe(4);
    expect(custStats.totalUnits).toBe(260 + 230 + 240 + 110);
    expect(custStats.lastActivityDate).toBe('2026-11-24');

    const supStats = calcPartyStockSummary(sup1, seed);
    expect(supStats.totalTransactions).toBe(6);
    expect(supStats.totalUnits).toBe(350 + 380 + 280 + 260 + 220 + 200);
    expect(supStats.lastActivityDate).toBe('2026-11-20');
  });

  it('calcAlerts generates only low_stock, out_of_stock, and high_damage inventory alerts', () => {
    const state = createEmptyState();
    state.products = [
      {
        id: 'p-oos',
        code: 'OOS-1',
        name: 'T-Shirt',
        category: 'T-Shirt',
        brand: 'SR',
        size: 'M',
        color: 'Black',
        unit: 'piece',
        lowStockLimit: 10,
        openingStock: 0,
      },
      {
        id: 'p-low',
        code: 'LOW-1',
        name: 'Shirt',
        category: 'Shirt',
        brand: 'SR',
        size: 'L',
        color: 'White',
        unit: 'piece',
        lowStockLimit: 20,
        openingStock: 12,
      },
    ];
    state.damages = [
      {
        id: 'd1',
        date: '2026-11-20',
        productId: 'p-low',
        quantity: 4,
        reason: 'Water stain',
      },
    ];

    const alerts = calcAlerts(state);
    expect(alerts.some((a) => a.category === 'out_of_stock' && a.entityId === 'p-oos')).toBe(true);
    expect(alerts.some((a) => a.category === 'low_stock' && a.entityId === 'p-low')).toBe(true);
    expect(alerts.some((a) => a.category === 'high_damage' && a.entityId === 'p-low')).toBe(true);
    for (const alert of alerts) {
      expect(['low_stock', 'out_of_stock', 'high_damage']).toContain(alert.category);
    }
  });

  it('calcCourierSummary computes per-courier totals, date filtering, and (date, courier) breakdown', () => {
    expect(COURIER_PRESETS).toContain('Sundarban');
    expect(COURIER_PRESETS).toContain('Jononi');
    expect(COURIER_PRESETS).toContain('AJR');

    const state = createEmptyState();
    state.products = [
      {
        id: 'p1',
        code: 'TS-BLK-M',
        name: 'T-Shirt',
        category: 'T-Shirt',
        brand: 'SR',
        size: 'M',
        color: 'Black',
        unit: 'piece',
        lowStockLimit: 10,
        openingStock: 100,
      },
      {
        id: 'p2',
        code: 'DN-IND-32',
        name: 'Denim Pant',
        category: 'Pant',
        brand: 'SR',
        size: '32',
        color: 'Indigo',
        unit: 'piece',
        lowStockLimit: 10,
        openingStock: 100,
      },
    ];
    state.sales = [
      {
        id: 's1',
        date: '2026-11-10',
        invoiceNo: 'OUT-1',
        customerId: 'c1',
        productId: 'p1',
        quantity: 30,
        salesperson: 'Tanvir',
        courier: 'Steadfast',
        trackingNo: 'SF-101',
      },
      {
        id: 's2',
        date: '2026-11-10',
        invoiceNo: 'OUT-2',
        customerId: 'c2',
        productId: 'p1',
        quantity: 20,
        salesperson: 'Tanvir',
        courier: 'Steadfast',
        trackingNo: 'SF-102',
      },
      {
        id: 's3',
        date: '2026-11-10',
        invoiceNo: 'OUT-3',
        customerId: 'c2',
        productId: 'p2',
        quantity: 15,
        salesperson: 'Nayeem',
        courier: 'Steadfast',
        trackingNo: 'SF-103',
      },
      {
        id: 's4',
        date: '2026-11-12',
        invoiceNo: 'OUT-4',
        customerId: 'c3',
        productId: 'p2',
        quantity: 40,
        salesperson: 'Nayeem',
        // omitted courier should default to 'Direct Pickup'
      },
      {
        id: 's5',
        date: '2026-10-15',
        invoiceNo: 'OUT-5',
        customerId: 'c1',
        productId: 'p1',
        quantity: 50,
        salesperson: 'Tanvir',
        courier: 'Pathao',
        trackingNo: 'PTH-201',
      },
    ];

    const all = calcCourierSummary(state);
    expect(all.totalDispatches).toBe(5);
    expect(all.totalDispatchedUnits).toBe(155);
    expect(all.byCourier[0]).toEqual({
      courier: 'Steadfast',
      dispatchCount: 3,
      totalUnits: 65,
      lastDispatchDate: '2026-11-10',
    });
    expect(all.byCourier[1]?.courier).toBe('Pathao');
    expect(all.byCourier[2]?.courier).toBe('Direct Pickup');

    // (date, courier) breakdown sorted by date desc; p1 aggregated to TS-BLK-M (50)
    expect(all.byDateAndCourier[0]).toEqual({
      date: '2026-11-12',
      courier: 'Direct Pickup',
      dispatchCount: 1,
      totalUnits: 40,
      products: ['DN-IND-32 (40)'],
    });
    expect(all.byDateAndCourier[1]).toEqual({
      date: '2026-11-10',
      courier: 'Steadfast',
      dispatchCount: 3,
      totalUnits: 65,
      products: ['TS-BLK-M (50)', 'DN-IND-32 (15)'],
    });

    // Date-filtered check (November only)
    const novOnly = calcCourierSummary(state, { from: '2026-11-01', to: '2026-11-30' });
    expect(novOnly.totalDispatches).toBe(4);
    expect(novOnly.totalDispatchedUnits).toBe(105);
    expect(novOnly.byCourier.some((c) => c.courier === 'Pathao')).toBe(false);

    // Seed data check
    const seedSummary = calcCourierSummary(createSeedState());
    expect(seedSummary.totalDispatches).toBe(20);
    expect(seedSummary.byCourier.length).toBeGreaterThanOrEqual(5);
  });

  it('calcDailyTotalsByDate computes per-day counts, netMovement, and running closingStockOnDate matching calcStockTotals', () => {
    const state = createEmptyState();
    state.products = [
      {
        id: 'p1',
        code: 'TS-BLK-M',
        name: 'T-Shirt',
        category: 'T-Shirt',
        brand: 'SR',
        size: 'M',
        color: 'Black',
        unit: 'piece',
        lowStockLimit: 10,
        openingStock: 100,
      },
    ];
    state.purchases = [
      { id: 'pur1', date: '2026-11-01', billNo: 'IN-1', supplierId: 's1', productId: 'p1', quantity: 50 },
    ];
    state.sales = [
      { id: 'sal1', date: '2026-11-01', invoiceNo: 'OUT-1', customerId: 'c1', productId: 'p1', quantity: 20, salesperson: 'Tanvir' },
      { id: 'sal2', date: '2026-11-05', invoiceNo: 'OUT-2', customerId: 'c1', productId: 'p1', quantity: 35, salesperson: 'Tanvir' },
    ];
    state.returns = [
      { id: 'ret1', date: '2026-11-05', type: 'sales_return', originalRef: 'OUT-1', productId: 'p1', quantity: 5, reason: 'Exchange' },
      { id: 'ret2', date: '2026-11-08', type: 'purchase_return', originalRef: 'IN-1', productId: 'p1', quantity: 4, reason: 'Defect' },
    ];
    state.damages = [
      { id: 'dmg1', date: '2026-11-08', productId: 'p1', quantity: 3, reason: 'Tear' },
    ];

    const daily = calcDailyTotalsByDate(state);
    expect(daily.length).toBe(3);

    // Sorted newest date first
    expect(daily.map((d) => d.date)).toEqual(['2026-11-08', '2026-11-05', '2026-11-01']);

    // 2026-11-01: opening 100 + 50 - 20 = 130 (net +30)
    expect(daily[2]).toEqual({
      date: '2026-11-01',
      stockInCount: 1,
      stockInUnits: 50,
      stockOutCount: 1,
      stockOutUnits: 20,
      customerReturnsCount: 0,
      customerReturnsUnits: 0,
      supplierReturnsCount: 0,
      supplierReturnsUnits: 0,
      damagedCount: 0,
      damagedUnits: 0,
      netMovement: 30,
      closingStockOnDate: 130,
    });

    // 2026-11-05: 130 - 35 + 5 = 100 (net -30)
    expect(daily[1]?.netMovement).toBe(-30);
    expect(daily[1]?.closingStockOnDate).toBe(100);
    expect(daily[1]?.customerReturnsCount).toBe(1);
    expect(daily[1]?.customerReturnsUnits).toBe(5);

    // 2026-11-08: 100 - 4 - 3 = 93 (net -7)
    expect(daily[0]?.netMovement).toBe(-7);
    expect(daily[0]?.closingStockOnDate).toBe(93);
    expect(daily[0]?.supplierReturnsCount).toBe(1);
    expect(daily[0]?.damagedCount).toBe(1);
    expect(daily[0]?.closingStockOnDate).toBe(calcStockTotals(state).currentStock);

    // Verify against full seed state
    const seed = createSeedState();
    const seedDaily = calcDailyTotalsByDate(seed);
    expect(seedDaily.length).toBeGreaterThan(10);
    expect(seedDaily[0]?.closingStockOnDate).toBe(calcStockTotals(seed).currentStock);
  });

  it('keeps calcStockTotals and calcStockPeriodSummary consistent when products and exchanges are added or deleted', () => {
    const state = createEmptyState();
    const p1: Product = {
      id: 'p1',
      code: 'TS-01',
      name: 'T-Shirt',
      category: 'T-Shirt',
      brand: 'SR',
      size: 'M',
      color: 'Black',
      unit: 'piece',
      lowStockLimit: 5,
      openingStock: 20,
    };
    const p2: Product = {
      id: 'p2',
      code: 'PT-01',
      name: 'Pant',
      category: 'Pant',
      brand: 'SR',
      size: '32',
      color: 'Navy',
      unit: 'dozen',
      lowStockLimit: 5,
      openingStock: 10,
    };
    state.products = [p1, p2];
    state.purchases = [
      { id: 'pur1', date: '2026-11-01', billNo: 'IN-1', supplierId: 's1', productId: 'p1', quantity: 10 },
      { id: 'pur2', date: '2026-11-01', billNo: 'IN-2', supplierId: 's1', productId: 'p2', quantity: 5 },
    ];
    state.sales = [
      { id: 'sal1', date: '2026-11-02', invoiceNo: 'OUT-1', customerId: 'c1', productId: 'p1', quantity: 4, salesperson: 'A' },
      { id: 'sal2', date: '2026-11-02', invoiceNo: 'OUT-2', customerId: 'c1', productId: 'p2', quantity: 3, salesperson: 'A' },
    ];

    // Add an exchange: customer returns p1 (qty 2) and receives p2 (qty 2) via EX-OUT-1
    state.returns.push({
      id: 'ret-ex-1',
      date: '2026-11-03',
      type: 'sales_return',
      originalRef: 'OUT-1',
      productId: 'p1',
      quantity: 2,
      reason: '[Exchange -> Pant] Size swap',
    });
    state.sales.push({
      id: 'sal-ex-1',
      date: '2026-11-03',
      invoiceNo: 'EX-OUT-1',
      customerId: 'c1',
      productId: 'p2',
      quantity: 2,
      salesperson: 'A',
    });

    const totalsWithExchange = calcStockTotals(state);
    const periodWithExchange = calcStockPeriodSummary(state);
    expect(totalsWithExchange.currentStock).toBe(totalsWithExchange.opening + periodWithExchange.netMovement);
    expect(calcDailyTotalsByDate(state)[0]?.closingStockOnDate).toBe(totalsWithExchange.currentStock);

    // Delete the exchange pair (both return and EX- sale)
    state.returns = state.returns.filter((r) => r.id !== 'ret-ex-1');
    state.sales = state.sales.filter((s) => s.id !== 'sal-ex-1');

    const totalsAfterExchangeDelete = calcStockTotals(state);
    const periodAfterExchangeDelete = calcStockPeriodSummary(state);
    expect(totalsAfterExchangeDelete.currentStock).toBe(
      totalsAfterExchangeDelete.opening + periodAfterExchangeDelete.netMovement,
    );

    // Delete p2 and its referencing transactions (matching deleteProduct)
    state.products = state.products.filter((p) => p.id !== 'p2');
    state.purchases = state.purchases.filter((pur) => pur.productId !== 'p2');
    state.sales = state.sales.filter((sal) => sal.productId !== 'p2');
    state.returns = state.returns.filter((ret) => ret.productId !== 'p2');
    state.damages = state.damages.filter((dmg) => dmg.productId !== 'p2');

    const totalsAfterProductDelete = calcStockTotals(state);
    const periodAfterProductDelete = calcStockPeriodSummary(state);
    expect(totalsAfterProductDelete.totalSkus).toBe(1);
    expect(totalsAfterProductDelete.currentStock).toBe(20 + 10 - 4);
    expect(totalsAfterProductDelete.currentStock).toBe(
      totalsAfterProductDelete.opening + periodAfterProductDelete.netMovement,
    );
    expect(calcDailyTotalsByDate(state)[0]?.closingStockOnDate).toBe(totalsAfterProductDelete.currentStock);
  });
});

describe('Seed Data Integrity & RBAC', () => {
  it('seed contains all 8 garment products across 16 SKUs with non-negative stock', () => {
    const seed = createSeedState();
    expect(seed.company.name).toBe('Salma Rahman');
    expect(seed.company.tagline).toBe('Trading House');
    expect(seed.company.logoDataUrl).toBe('/company-logo.png');

    const productNames = new Set(seed.products.map((p) => p.name));
    for (const required of [
      'T-Shirt',
      'Export Pant',
      'Local Pant',
      'Shirt',
      'Polo',
      'Brand Pant',
      'Drop Shoulder T-Shirt',
      'Denim Pant',
    ]) {
      expect(productNames.has(required)).toBe(true);
    }

    for (const p of seed.products) {
      const st = calcProductStock(p, seed.purchases, seed.sales, seed.returns, seed.damages);
      expect(st.currentStock).toBeGreaterThanOrEqual(0);
    }
  });

  it('keeps Owner (Admin) as the only role with full access to all 12 sections', () => {
    expect(getAllowedPages('owner').length).toBe(12);
    expect(canAccessPage('owner', 'settings')).toBe(true);
    expect(canAccessPage('owner', 'damages')).toBe(true);
    expect(canAccessPage('owner', 'offline_sales')).toBe(true);
    expect(canAccessPage('owner', 'exchanges')).toBe(true);
    expect(canMutate('owner', 'settings')).toBe(true);
    expect(getRoleMeta('owner').shortLabel).toBe('Owner');
  });
});
