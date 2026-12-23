import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  Calendar,
  CheckCircle2,
  Download,
  Flame,
  PackageCheck,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { resolveOfflineSaleProductId } from '@/lib/calculations';
import { exportToPDF, formatDate, todayISO } from '@/lib/format';
import { PRODUCT_CATEGORIES } from '@/lib/garment-presets';
import { canMutate } from '@/lib/rbac';
import { useErp } from '@/store/erp-store';
import type { BookingStatus, Product, ProductCategory } from '@/types/erp';

type StockStatusFilter = 'All' | 'Low Stock' | 'Healthy';

export function StockPage() {
  const { state, stockByProductId, updateProduct } = useErp();
  const canEdit = canMutate(state.currentRole, 'products');

  const handleBookingStatusChange = (product: Product, nextStatus: BookingStatus) => {
    updateProduct(product.id, { bookingStatus: nextStatus });
    toast.success(
      nextStatus === 'paid'
        ? `Marked CN ${product.code} booking as Paid`
        : `Marked CN ${product.code} booking as Due`,
    );
  };

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [statusFilter, setStatusFilter] = useState<StockStatusFilter>('All');

  const ledgerRows = useMemo(() => {
    if (!dateFilter) {
      return state.products.map((product) => {
        const summary = stockByProductId[product.id];
        const opening = summary?.opening ?? product.openingStock;
        const purchased = summary?.purchased ?? 0;
        const sold = summary?.sold ?? 0;
        const salesReturned = summary?.salesReturned ?? 0;
        const purchaseReturned = summary?.purchaseReturned ?? 0;
        const damaged = summary?.damaged ?? 0;
        const currentStock = summary?.currentStock ?? product.openingStock;
        const isOutOfStock = summary?.isOutOfStock ?? currentStock <= 0;
        const isLowStock = summary?.isLowStock ?? currentStock <= product.lowStockLimit;

        return {
          product,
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
      });
    }

    return state.products.map((product) => {
      let priorDelta = 0;
      let purchased = 0;
      let sold = 0;
      let salesReturned = 0;
      let purchaseReturned = 0;
      let damaged = 0;

      for (const p of state.purchases) {
        if (p.productId !== product.id) continue;
        if (p.date < dateFilter) priorDelta += p.quantity;
        else if (p.date === dateFilter) purchased += p.quantity;
      }
      for (const s of state.sales) {
        if (s.productId !== product.id) continue;
        if (s.date < dateFilter) priorDelta -= s.quantity;
        else if (s.date === dateFilter) sold += s.quantity;
      }
      for (const o of state.offlineSales ?? []) {
        if (resolveOfflineSaleProductId(o, state.products) !== product.id) continue;
        if (o.date < dateFilter) priorDelta -= o.quantity;
        else if (o.date === dateFilter) sold += o.quantity;
      }
      for (const r of state.returns) {
        if (r.productId !== product.id) continue;
        if (r.type === 'sales_return') {
          if (r.date < dateFilter) priorDelta += r.quantity;
          else if (r.date === dateFilter) salesReturned += r.quantity;
        } else {
          if (r.date < dateFilter) priorDelta -= r.quantity;
          else if (r.date === dateFilter) purchaseReturned += r.quantity;
        }
      }
      for (const d of state.damages) {
        if (d.productId !== product.id) continue;
        if (d.date < dateFilter) priorDelta -= d.quantity;
        else if (d.date === dateFilter) damaged += d.quantity;
      }

      const opening = product.openingStock + priorDelta;
      const currentStock =
        opening + purchased - sold + salesReturned - purchaseReturned - damaged;
      const isOutOfStock = currentStock <= 0;
      const isLowStock = currentStock <= product.lowStockLimit;

      return {
        product,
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
    });
  }, [
    state.products,
    state.purchases,
    state.sales,
    state.offlineSales,
    state.returns,
    state.damages,
    stockByProductId,
    dateFilter,
  ]);

  const totals = useMemo(() => {
    let opening = 0;
    let purchased = 0;
    let sold = 0;
    let salesReturned = 0;
    let purchaseReturned = 0;
    let damaged = 0;
    let currentStock = 0;
    let lowStockCount = 0;

    for (const row of ledgerRows) {
      opening += row.opening;
      purchased += row.purchased;
      sold += row.sold;
      salesReturned += row.salesReturned;
      purchaseReturned += row.purchaseReturned;
      damaged += row.damaged;
      currentStock += row.currentStock;
      if (row.isLowStock) lowStockCount += 1;
    }

    return {
      opening,
      purchased,
      sold,
      salesReturned,
      purchaseReturned,
      netReturned: salesReturned - purchaseReturned,
      damaged,
      currentStock,
      lowStockCount,
    };
  }, [ledgerRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgerRows.filter((row) => {
      if (categoryFilter !== 'All' && row.product.category !== categoryFilter) return false;
      if (statusFilter === 'Low Stock' && !row.isLowStock) return false;
      if (statusFilter === 'Healthy' && row.isLowStock) return false;
      if (!q) return true;
      const p = row.product;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [ledgerRows, search, categoryFilter, statusFilter]);

  const filteredTotals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => ({
        opening: acc.opening + r.opening,
        purchased: acc.purchased + r.purchased,
        sold: acc.sold + r.sold,
        salesReturned: acc.salesReturned + r.salesReturned,
        purchaseReturned: acc.purchaseReturned + r.purchaseReturned,
        damaged: acc.damaged + r.damaged,
        currentStock: acc.currentStock + r.currentStock,
      }),
      {
        opening: 0,
        purchased: 0,
        sold: 0,
        salesReturned: 0,
        purchaseReturned: 0,
        damaged: 0,
        currentStock: 0,
      },
    );
  }, [filteredRows]);

  const maxStockForBar = useMemo(() => {
    let maxVal = 1;
    for (const r of ledgerRows) {
      if (r.currentStock > maxVal) maxVal = r.currentStock;
      if (r.product.lowStockLimit * 2 > maxVal) maxVal = r.product.lowStockLimit * 2;
    }
    return maxVal;
  }, [ledgerRows]);

  const handleExportPDF = () => {
    const headers = [
      'CN Number',
      'Product',
      'Type',
      'Opening',
      'Stock In (+)',
      'Stock Out (-)',
      'Returned (+)',
      'Damaged (-)',
      'Current Stock',
      'Booking',
      'Low Limit',
      'Status',
    ];
    const rows: (string | number)[][] = filteredRows.map((r) => {
      const hasBooking = Boolean(r.product.bookingDate || r.product.bookingStatus);
      const bookingLabel = hasBooking
        ? `${r.product.bookingDate ? `${formatDate(r.product.bookingDate)} · ` : ''}${
            r.product.bookingStatus === 'paid' ? 'Paid' : 'Due'
          }`
        : '—';
      return [
        r.product.code,
        r.product.name,
        r.product.category,
        r.opening,
        r.purchased,
        r.sold,
        r.salesReturned,
        r.damaged,
        r.currentStock,
        bookingLabel,
        r.product.lowStockLimit,
        r.isOutOfStock ? 'Out of Stock' : r.isLowStock ? 'Low Stock' : 'Healthy',
      ];
    });

    if (filteredRows.length > 0) {
      rows.push([
        'TOTAL',
        `${filteredRows.length} products`,
        '',
        filteredTotals.opening,
        filteredTotals.purchased,
        filteredTotals.sold,
        filteredTotals.salesReturned,
        filteredTotals.damaged,
        filteredTotals.currentStock,
        '',
        '',
        '',
      ]);
    }

    exportToPDF({
      filename: dateFilter ? `stock-ledger-${dateFilter}` : `stock-ledger-${todayISO()}`,
      title: dateFilter
        ? `Stock Movement Ledger — ${formatDate(dateFilter)}`
        : 'Stock Movement Ledger',
      subtitle: dateFilter
        ? `Single-day stock reconciliation for ${formatDate(dateFilter)} (Opening + Stock In − Stock Out + Returned − Damaged)`
        : 'Current Stock = Opening + Stock In − Stock Out + Returned − Damaged',
      headers,
      rows,
      company: state.company,
      summary: [
        { label: 'Opening', value: `${filteredTotals.opening.toLocaleString('en-IN')} pcs` },
        {
          label: 'Stock In (+)',
          value: `+${filteredTotals.purchased.toLocaleString('en-IN')} pcs`,
          tone: 'success',
        },
        { label: 'Stock Out (−)', value: `−${filteredTotals.sold.toLocaleString('en-IN')} pcs` },
        {
          label: 'Current Stock',
          value: `${filteredTotals.currentStock.toLocaleString('en-IN')} pcs`,
          tone: 'success',
        },
      ],
      orientation: 'landscape',
    });
    toast.success(`Opened Stock Ledger PDF (${filteredRows.length} products)`);
  };

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl lg:text-3xl">
            Stock
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Real-time garment stock quantities reconciled across opening stock, stock in, stock out,
            returns, and damaged pieces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="date"
                aria-label="Filter stock ledger by date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-9 w-[172px] rounded-full border bg-card/90 pl-8 pr-3 text-xs font-medium text-foreground shadow-xs outline-none transition hover:bg-card focus:border-primary sm:h-10 sm:text-sm"
              />
            </div>
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                title="Clear date filter"
                className="inline-flex h-9 items-center gap-1 rounded-full border bg-card/80 px-2.5 text-xs font-medium text-muted-foreground transition hover:bg-card hover:text-foreground sm:h-10"
              >
                <X className="size-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
          </div>
          <Button
            variant="outline"
            onClick={handleExportPDF}
            className="h-9 rounded-full border-border bg-card px-3.5 text-xs hover:bg-accent sm:px-4 sm:text-sm"
          >
            <Download className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Summary KPI Strip (no bottom helper text) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-7">
        <div className="card-surface min-w-0 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <span className="truncate">Opening</span>
            <Boxes className="h-3.5 w-3.5 shrink-0" />
          </div>
          <p className="mt-2 truncate text-lg font-semibold tabular-nums text-foreground sm:text-2xl">
            {totals.opening.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <span className="truncate">Stock In (+)</span>
            <ArrowDownLeft className="h-3.5 w-3.5 shrink-0 text-success" />
          </div>
          <p className="mt-2 truncate text-lg font-semibold tabular-nums text-success sm:text-2xl">
            +{totals.purchased.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <span className="truncate">Stock Out (−)</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-foreground" />
          </div>
          <p className="mt-2 truncate text-lg font-semibold tabular-nums text-foreground sm:text-2xl">
            −{totals.sold.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <span className="truncate">Net Returned</span>
            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          </div>
          <p className="mt-2 truncate text-lg font-semibold tabular-nums text-foreground sm:text-2xl">
            {totals.netReturned >= 0 ? `+${totals.netReturned}` : totals.netReturned}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <span className="truncate">Damaged / Lost (−)</span>
            <Flame className="h-3.5 w-3.5 shrink-0 text-peach" />
          </div>
          <p className="mt-2 truncate text-lg font-semibold tabular-nums text-peach sm:text-2xl">
            −{totals.damaged.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="card-surface min-w-0 border border-lime/40 bg-lime-soft/40 p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-medium text-foreground sm:text-xs">
            <span className="truncate">Current Stock</span>
            <PackageCheck className="h-3.5 w-3.5 shrink-0 text-success" />
          </div>
          <p className="mt-2 truncate text-lg font-bold tabular-nums text-foreground sm:text-2xl">
            {totals.currentStock.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="card-surface col-span-2 min-w-0 p-3.5 sm:col-span-1 sm:p-4">
          <div className="flex items-center justify-between gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <span className="truncate">Low-Stock Alerts</span>
            <AlertTriangle
              className={`h-3.5 w-3.5 shrink-0 ${
                totals.lowStockCount > 0 ? 'text-peach' : 'text-success'
              }`}
            />
          </div>
          <p
            className={`mt-2 truncate text-lg font-semibold tabular-nums sm:text-2xl ${
              totals.lowStockCount > 0 ? 'text-peach' : 'text-success'
            }`}
          >
            {totals.lowStockCount}
          </p>
        </div>
      </div>

      {/* Visual Formula Banner */}
      <div className="card-surface flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5 sm:py-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-xs">
          Stock Formula
        </div>
        <div className="flex flex-wrap items-center gap-1 text-[11px] font-medium sm:gap-1.5 sm:text-xs">
          <span className="rounded-full bg-primary px-2.5 py-0.5 font-semibold text-primary-foreground sm:px-3 sm:py-1">
            Current Stock
          </span>
          <span className="px-0.5 text-muted-foreground">=</span>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-foreground sm:px-2.5 sm:py-1">
            Opening
          </span>
          <span className="font-bold text-success">+</span>
          <span className="rounded-full bg-lime-soft px-2 py-0.5 text-success sm:px-2.5 sm:py-1">
            Stock In
          </span>
          <span className="font-bold text-peach">−</span>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-foreground sm:px-2.5 sm:py-1">
            Stock Out
          </span>
          <span className="font-bold text-success">+</span>
          <span className="rounded-full bg-lime-soft px-2 py-0.5 text-success sm:px-2.5 sm:py-1">
            Returned
          </span>
          <span className="font-bold text-peach">−</span>
          <span className="rounded-full bg-peach-soft px-2 py-0.5 text-peach sm:px-2.5 sm:py-1">
            Damaged
          </span>
        </div>
      </div>

      {/* Stock Movement Ledger */}
      <div className="card-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border/70 p-3.5 sm:p-5">
          {/* Search & Filters */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="relative w-full lg:max-w-sm">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search CN number, product, or type..."
                  className="h-9 w-full rounded-full border-border bg-secondary/50 pl-10 pr-4 text-xs sm:h-10 sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                {(['All', ...PRODUCT_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                      categoryFilter === cat
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground'
                    }`}
                  >
                    {cat}
                  </button>
                ))}

                <div className="mx-1 hidden h-5 w-px bg-border sm:block" />

                {(['All', 'Low Stock', 'Healthy'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                      statusFilter === st
                        ? st === 'Low Stock'
                          ? 'border-peach/40 bg-peach-soft text-peach shadow-sm'
                          : st === 'Healthy'
                            ? 'border-lime/50 bg-lime-soft text-success shadow-sm'
                            : 'border-primary bg-primary text-primary-foreground shadow-sm'
                        : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
        </div>

        {/* Ledger Table */}
        <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border/70 bg-secondary/40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:text-xs">
                  <th className="px-3.5 py-3 sm:px-5 sm:py-3.5">Product (CN Number)</th>
                  <th className="px-2.5 py-3 text-right sm:px-3 sm:py-3.5">Opening</th>
                  <th className="px-2.5 py-3 text-right text-success sm:px-3 sm:py-3.5">
                    Stock In (+)
                  </th>
                  <th className="px-2.5 py-3 text-right sm:px-3 sm:py-3.5">Stock Out (−)</th>
                  <th className="px-2.5 py-3 text-right text-success sm:px-3 sm:py-3.5">
                    Returned (+)
                  </th>
                  <th className="px-2.5 py-3 text-right text-peach sm:px-3 sm:py-3.5">
                    Damaged (−)
                  </th>
                  <th className="px-3 py-3 sm:px-4 sm:py-3.5">Current Stock</th>
                  <th className="px-3 py-3 sm:px-4 sm:py-3.5">Booking</th>
                  <th className="px-2.5 py-3 text-right sm:px-3 sm:py-3.5">Low Limit</th>
                  <th className="px-3.5 py-3 sm:px-5 sm:py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {filteredRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-12 text-center text-muted-foreground sm:px-6 sm:py-14"
                    >
                      <Boxes className="mx-auto mb-2 h-8 w-8 opacity-40" />
                      <p className="font-medium text-foreground">
                        No stock records match your filter
                      </p>
                      <p className="mt-1 text-xs">
                        Clear the search or status filter to view all products.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const pct = Math.min(
                      100,
                      Math.max(4, Math.round((Math.max(0, row.currentStock) / maxStockForBar) * 100)),
                    );
                    const barClass = row.isOutOfStock
                      ? 'bg-destructive'
                      : row.isLowStock
                        ? 'bg-peach'
                        : 'bar-lime';

                    return (
                      <tr
                        key={row.product.id}
                        className="transition-colors hover:bg-secondary/35"
                      >
                        <td className="px-3.5 py-2.5 align-middle sm:px-5 sm:py-3.5">
                          <div className="flex items-center gap-2 sm:gap-2.5">
                            <span className="rounded-lg bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground sm:py-1 sm:text-xs">
                              {row.product.code}
                            </span>
                            <div>
                              <div className="font-medium text-foreground">
                                {row.product.name}
                              </div>
                              <div className="text-[11px] text-muted-foreground sm:text-xs">
                                {row.product.category}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right align-middle tabular-nums text-muted-foreground sm:px-3 sm:py-3.5">
                          {row.opening}
                        </td>
                        <td className="px-2.5 py-2.5 text-right align-middle font-medium tabular-nums text-success sm:px-3 sm:py-3.5">
                          {row.purchased > 0 ? `+${row.purchased}` : '0'}
                        </td>
                        <td className="px-2.5 py-2.5 text-right align-middle font-medium tabular-nums text-foreground sm:px-3 sm:py-3.5">
                          {row.sold > 0 ? `−${row.sold}` : '0'}
                        </td>
                        <td className="px-2.5 py-2.5 text-right align-middle tabular-nums text-success sm:px-3 sm:py-3.5">
                          {row.salesReturned > 0 ? `+${row.salesReturned}` : '0'}
                        </td>
                        <td className="px-2.5 py-2.5 text-right align-middle tabular-nums text-peach sm:px-3 sm:py-3.5">
                          {row.damaged > 0 ? `−${row.damaged}` : '0'}
                        </td>
                        <td className="px-3 py-2.5 align-middle sm:px-4 sm:py-3.5">
                          <div className="flex items-center gap-2.5 sm:gap-3">
                            <span
                              className={`w-9 text-right text-xs font-bold tabular-nums sm:w-10 sm:text-sm ${
                                row.isOutOfStock
                                  ? 'text-destructive'
                                  : row.isLowStock
                                    ? 'text-peach'
                                    : 'text-foreground'
                              }`}
                            >
                              {row.currentStock}
                            </span>
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-secondary sm:h-2.5 sm:w-24">
                              <div
                                className={`animate-bar-x h-full rounded-full ${barClass}`}
                                style={{ width: `${row.currentStock <= 0 ? 0 : pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 align-middle sm:px-4 sm:py-3.5">
                          {row.product.bookingDate || row.product.bookingStatus ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {row.product.bookingDate && (
                                <span className="whitespace-nowrap text-[11px] text-muted-foreground sm:text-xs">
                                  {formatDate(row.product.bookingDate)}
                                </span>
                              )}
                              {canEdit ? (
                                <select
                                  aria-label={`Booking payment status for ${row.product.code}`}
                                  value={row.product.bookingStatus === 'paid' ? 'paid' : 'due'}
                                  onChange={(e) =>
                                    handleBookingStatusChange(
                                      row.product,
                                      e.target.value as BookingStatus,
                                    )
                                  }
                                  className={`h-7 cursor-pointer rounded-full border-0 px-2.5 text-[11px] font-semibold outline-none transition sm:text-xs ${
                                    row.product.bookingStatus === 'paid'
                                      ? 'bg-lime-soft text-success'
                                      : 'bg-peach-soft text-peach'
                                  }`}
                                >
                                  <option value="due">Due</option>
                                  <option value="paid">Paid</option>
                                </select>
                              ) : (
                                <span
                                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    row.product.bookingStatus === 'paid'
                                      ? 'bg-lime-soft text-success'
                                      : 'bg-peach-soft text-peach'
                                  }`}
                                >
                                  {row.product.bookingStatus === 'paid' ? 'Paid' : 'Due'}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-2.5 py-2.5 text-right align-middle tabular-nums text-muted-foreground sm:px-3 sm:py-3.5">
                          {row.product.lowStockLimit}
                        </td>
                        <td className="px-3.5 py-2.5 align-middle sm:px-5 sm:py-3.5">
                          {row.isOutOfStock ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive sm:px-2.5 sm:py-1 sm:text-xs">
                              <span className="h-1.5 w-1.5 rounded-full bg-destructive" />
                              Out of Stock
                            </span>
                          ) : row.isLowStock ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-peach-soft px-2 py-0.5 text-[11px] font-medium text-peach sm:px-2.5 sm:py-1 sm:text-xs">
                              <AlertTriangle className="h-3 w-3" />
                              Low Stock
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-lime-soft px-2 py-0.5 text-[11px] font-medium text-success sm:px-2.5 sm:py-1 sm:text-xs">
                              <CheckCircle2 className="h-3 w-3" />
                              Healthy
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {filteredRows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-border bg-secondary/40 text-[11px] font-semibold text-foreground sm:text-xs">
                    <td className="px-3.5 py-3 sm:px-5 sm:py-3.5">
                      Total ({filteredRows.length} products)
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums sm:px-3 sm:py-3.5">
                      {filteredTotals.opening}
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums text-success sm:px-3 sm:py-3.5">
                      +{filteredTotals.purchased}
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums sm:px-3 sm:py-3.5">
                      −{filteredTotals.sold}
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums text-success sm:px-3 sm:py-3.5">
                      +{filteredTotals.salesReturned}
                    </td>
                    <td className="px-2.5 py-3 text-right tabular-nums text-peach sm:px-3 sm:py-3.5">
                      −{filteredTotals.damaged}
                    </td>
                    <td className="px-3 py-3 text-xs font-bold tabular-nums sm:px-4 sm:py-3.5 sm:text-sm">
                      {filteredTotals.currentStock} pcs
                    </td>
                    <td
                      colSpan={3}
                      className="px-3.5 py-3 text-right text-muted-foreground sm:px-5 sm:py-3.5"
                    >
                      Formula verified
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
      </div>
    </div>
  );
}
