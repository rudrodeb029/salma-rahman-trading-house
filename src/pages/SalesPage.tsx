import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Calendar,
  Download,
  FileText,
  PackageMinus,
  Plus,
  Printer,
  Search,
  Trash2,
  Truck,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useErp } from '@/store/erp-store';
import { calcCourierSummary } from '@/lib/calculations';
import { exportToPDF, formatDate, todayISO } from '@/lib/format';
import { canMutate } from '@/lib/rbac';
import { COURIER_PRESETS } from '@/types/erp';
import type { Sale } from '@/types/erp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const CUSTOM_COURIER_VALUE = '__custom__';

function generateNextInvoiceNo(sales: Sale[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  for (const s of sales) {
    const match = s.invoiceNo.match(/(\d+)$/);
    if (match?.[1]) {
      const n = Number(match[1]);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return `OUT-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function NewSaleDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state, stockByProductId, addSale } = useErp();

  const customers = useMemo(
    () => state.parties.filter((p) => p.type === 'customer'),
    [state.parties],
  );

  const knownSalespersons = useMemo(() => {
    const set = new Set<string>(['Salma Rahman']);
    for (const s of state.sales) {
      if (s.salesperson) set.add(s.salesperson);
    }
    return Array.from(set);
  }, [state.sales]);

  const [date, setDate] = useState(todayISO());
  const [invoiceNo, setInvoiceNo] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [salesperson, setSalesperson] = useState('Salma Rahman');
  const [courierSelect, setCourierSelect] = useState<string>(COURIER_PRESETS[0]);
  const [customCourier, setCustomCourier] = useState('');
  const [trackingNo, setTrackingNo] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (open) {
      setDate(todayISO());
      setInvoiceNo(generateNextInvoiceNo(state.sales));
      setCustomerId(customers[0]?.id ?? '');
      setProductId(state.products[0]?.id ?? '');
      setQuantity('1');
      setSalesperson(knownSalespersons[0] ?? 'Salma Rahman');
      setCourierSelect(COURIER_PRESETS[0]);
      setCustomCourier('');
      setTrackingNo('');
      setNote('');
    }
  }, [open, customers, state.products, state.sales, knownSalespersons]);

  const selectedProduct = useMemo(
    () => state.products.find((p) => p.id === productId),
    [state.products, productId],
  );

  const availableStock = selectedProduct
    ? (stockByProductId[selectedProduct.id]?.currentStock ?? 0)
    : 0;

  const qtyNum = Math.max(0, Number(quantity) || 0);
  const exceedsStock = selectedProduct !== undefined && qtyNum > availableStock;
  const isCustomCourier = courierSelect === CUSTOM_COURIER_VALUE;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId) {
      toast.error('Please select a customer.');
      return;
    }
    if (!productId) {
      toast.error('Please select a product SKU.');
      return;
    }
    if (qtyNum <= 0) {
      toast.error('Quantity must be greater than 0.');
      return;
    }

    const resolvedCourier = isCustomCourier
      ? customCourier.trim() || 'Direct Pickup'
      : courierSelect;

    if (isCustomCourier && !customCourier.trim()) {
      toast.error('Please enter the custom courier name.');
      return;
    }

    const trimmedRef = invoiceNo.trim() || generateNextInvoiceNo(state.sales);
    const created = addSale({
      date,
      invoiceNo: trimmedRef,
      customerId,
      productId,
      quantity: qtyNum,
      salesperson: salesperson.trim() || 'Salma Rahman',
      courier: resolvedCourier,
      trackingNo: trackingNo.trim() || undefined,
      note: note.trim() || undefined,
    });

    toast.success(
      `Stock Out ${created.invoiceNo} recorded (−${created.quantity} pcs via ${resolvedCourier})`,
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 rounded-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-lime text-foreground">
              <PackageMinus className="h-4 w-4" />
            </span>
            Record Stock Out
          </DialogTitle>
          <DialogDescription>
            Dispatch garment units to a customer via courier or pickup. Live SKU stock updates
            immediately.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="out-date">Date</Label>
              <Input
                id="out-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="out-ref">Ref / Invoice No.</Label>
              <Input
                id="out-ref"
                value={invoiceNo}
                onChange={(e) => setInvoiceNo(e.target.value)}
                placeholder="OUT-2026-001"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="out-customer">Customer</Label>
              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger id="out-customer">
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.shopName})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="out-salesperson">Salesperson</Label>
              <Input
                id="out-salesperson"
                list="salesperson-options"
                value={salesperson}
                onChange={(e) => setSalesperson(e.target.value)}
                placeholder="Staff name"
                required
              />
              <datalist id="salesperson-options">
                {knownSalespersons.map((sp) => (
                  <option key={sp} value={sp} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="out-product">Product SKU</Label>
              {selectedProduct && (
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    availableStock <= selectedProduct.lowStockLimit
                      ? 'bg-peach-soft text-peach'
                      : 'bg-lime-soft text-foreground'
                  }`}
                >
                  Available Stock: {availableStock} pcs
                </span>
              )}
            </div>
            <Select value={productId} onValueChange={setProductId}>
              <SelectTrigger id="out-product">
                <SelectValue placeholder="Select product SKU" />
              </SelectTrigger>
              <SelectContent>
                {state.products.map((p) => {
                  const st = stockByProductId[p.id]?.currentStock ?? 0;
                  return (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.name} ({p.size}, {p.color}) • Stock: {st} pcs
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {exceedsStock && (
            <div className="flex items-start gap-2.5 rounded-2xl bg-peach-soft px-3.5 py-2.5 text-xs text-peach">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Quantity exceeds current stock!</p>
                <p className="opacity-90">
                  Requested {qtyNum} pcs, but only {availableStock} pcs available in inventory. You
                  can still proceed if stock is being reconciled.
                </p>
              </div>
            </div>
          )}

          {/* Courier & Tracking */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="out-courier">Courier / Delivery Method</Label>
              <Select value={courierSelect} onValueChange={setCourierSelect}>
                <SelectTrigger id="out-courier">
                  <SelectValue placeholder="Select courier" />
                </SelectTrigger>
                <SelectContent>
                  {COURIER_PRESETS.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_COURIER_VALUE}>Other (Custom)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="out-tracking">Tracking / Parcel ID (Optional)</Label>
              <Input
                id="out-tracking"
                value={trackingNo}
                onChange={(e) => setTrackingNo(e.target.value)}
                placeholder="e.g., SF-88214"
              />
            </div>
          </div>

          {isCustomCourier && (
            <div className="space-y-1.5">
              <Label htmlFor="out-custom-courier">Custom Courier Name</Label>
              <Input
                id="out-custom-courier"
                value={customCourier}
                onChange={(e) => setCustomCourier(e.target.value)}
                placeholder="Enter courier or transport service name..."
                required
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="out-qty">Quantity Out (pcs)</Label>
              <Input
                id="out-qty"
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="out-note">Note (Optional)</Label>
              <Input
                id="out-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Delivery challan or remark..."
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              Record Stock Out (−{qtyNum} pcs)
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SalesPage() {
  const { state, deleteSale } = useErp();
  const canEdit = canMutate(state.currentRole, 'sales');

  const [newSaleOpen, setNewSaleOpen] = useState(false);
  const [slipSale, setSlipSale] = useState<Sale | null>(null);
  const [search, setSearch] = useState('');
  const [salespersonFilter, setSalespersonFilter] = useState('all');
  const [courierFilter, setCourierFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [activeTab, setActiveTab] = useState<'dispatches' | 'daily'>('dispatches');

  const partyById = useMemo(() => {
    const map: Record<string, (typeof state.parties)[number]> = {};
    for (const p of state.parties) map[p.id] = p;
    return map;
  }, [state.parties]);

  const productById = useMemo(() => {
    const map: Record<string, (typeof state.products)[number]> = {};
    for (const p of state.products) map[p.id] = p;
    return map;
  }, [state.products]);

  const salespersons = useMemo(() => {
    const set = new Set<string>();
    for (const s of state.sales) {
      if (s.salesperson) set.add(s.salesperson);
    }
    return Array.from(set).sort();
  }, [state.sales]);

  const dailyStockOutTotals = useMemo(() => {
    const byDate = new Map<
      string,
      { date: string; dispatches: number; units: number; couriers: Set<string> }
    >();
    for (const s of state.sales) {
      const cName = s.courier?.trim() || 'Direct Pickup';
      const existing = byDate.get(s.date);
      if (existing) {
        existing.dispatches += 1;
        existing.units += s.quantity;
        existing.couriers.add(cName);
      } else {
        byDate.set(s.date, {
          date: s.date,
          dispatches: 1,
          units: s.quantity,
          couriers: new Set([cName]),
        });
      }
    }
    return Array.from(byDate.values())
      .map((item) => ({
        date: item.date,
        dispatches: item.dispatches,
        units: item.units,
        couriers: Array.from(item.couriers),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.sales]);

  const courierSummary = useMemo(
    () =>
      calcCourierSummary(
        state,
        dateFilter ? { from: dateFilter, to: dateFilter } : undefined,
      ),
    [state, dateFilter],
  );

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.sales]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((s) => {
        if (dateFilter && s.date !== dateFilter) return false;
        if (salespersonFilter !== 'all' && s.salesperson !== salespersonFilter) return false;
        const saleCourier = s.courier?.trim() || 'Direct Pickup';
        if (courierFilter !== 'all' && saleCourier !== courierFilter) return false;
        if (!q) return true;
        const customer = partyById[s.customerId];
        const product = productById[s.productId];
        return (
          s.invoiceNo.toLowerCase().includes(q) ||
          s.salesperson.toLowerCase().includes(q) ||
          saleCourier.toLowerCase().includes(q) ||
          (s.trackingNo?.toLowerCase().includes(q) ?? false) ||
          (s.note?.toLowerCase().includes(q) ?? false) ||
          (customer?.name.toLowerCase().includes(q) ?? false) ||
          (customer?.shopName.toLowerCase().includes(q) ?? false) ||
          (product?.name.toLowerCase().includes(q) ?? false) ||
          (product?.code.toLowerCase().includes(q) ?? false)
        );
      });
  }, [state.sales, search, salespersonFilter, courierFilter, dateFilter, partyById, productById]);

  const kpis = useMemo(() => {
    let totalOut = 0;
    const skuSet = new Set<string>();
    const custSet = new Set<string>();
    for (const s of filteredSales) {
      totalOut += s.quantity;
      skuSet.add(s.productId);
      custSet.add(s.customerId);
    }
    return {
      totalOut,
      totalDispatches: filteredSales.length,
      uniqueSkus: skuSet.size,
      activeCustomers: custSet.size,
    };
  }, [filteredSales]);

  const exportSalesList = (
    items: Sale[],
    opts: { filename: string; title: string; subtitle: string },
  ) => {
    const totalOut = items.reduce((sum, s) => sum + s.quantity, 0);
    const uniqueSkus = new Set(items.map((s) => s.productId)).size;
    const activeCustomers = new Set(items.map((s) => s.customerId)).size;
    const rows: (string | number)[][] = items.map((s) => {
      const cust = partyById[s.customerId];
      const prod = productById[s.productId];
      return [
        formatDate(s.date),
        s.invoiceNo,
        cust ? `${cust.name} (${cust.shopName})` : s.customerId,
        prod ? `${prod.code} - ${prod.name}` : s.productId,
        prod ? `${prod.size} / ${prod.color}` : '',
        `-${s.quantity} pcs`,
        s.courier?.trim() || 'Direct Pickup',
        s.trackingNo ?? '—',
        s.salesperson,
        s.note ?? '',
      ];
    });
    if (items.length > 0) {
      rows.push([
        'TOTAL',
        `${items.length} dispatch(es)`,
        '',
        '',
        '',
        `-${totalOut} pcs`,
        '',
        '',
        '',
        '',
      ]);
    }

    exportToPDF({
      filename: opts.filename,
      title: opts.title,
      subtitle: opts.subtitle,
      headers: [
        'Date',
        'Ref / Invoice No',
        'Customer',
        'Product',
        'Size / Color',
        'Qty Out',
        'Courier',
        'Tracking ID',
        'Salesperson',
        'Note',
      ],
      rows,
      company: state.company,
      summary: [
        { label: 'Total Stock Out', value: `-${totalOut} pcs` },
        { label: 'Total Dispatches', value: String(items.length) },
        { label: 'Unique SKUs Moved', value: String(uniqueSkus) },
        { label: 'Active Customers', value: String(activeCustomers) },
      ],
      orientation: 'landscape',
    });
  };

  const handleExportPDF = () => {
    const scopeParts: string[] = [`${filteredSales.length} dispatch(es)`];
    if (dateFilter) scopeParts.push(`Date: ${formatDate(dateFilter)}`);
    if (courierFilter !== 'all') scopeParts.push(`Courier: ${courierFilter}`);

    exportSalesList(filteredSales, {
      filename: `stock-out-register-${dateFilter || todayISO()}`,
      title: dateFilter
        ? `Stock Out (Deliveries) — ${formatDate(dateFilter)}`
        : 'Stock Out (Deliveries) Register',
      subtitle: `${scopeParts.join(' • ')} • Pure unit quantities`,
    });
    toast.success(`Opened Stock Out PDF (${filteredSales.length} dispatches)`);
  };

  const handleExportDayPDF = (dayDate: string) => {
    const dayItems = state.sales.filter((s) => s.date === dayDate);
    exportSalesList(dayItems, {
      filename: `stock-out-${dayDate}`,
      title: `Daily Stock Out Report — ${formatDate(dayDate)}`,
      subtitle: `${dayItems.length} dispatch(es) on ${formatDate(dayDate)} • Pure unit quantities`,
    });
    toast.success(`Opened Stock Out PDF for ${formatDate(dayDate)}`);
  };

  const handleDelete = (sale: Sale) => {
    deleteSale(sale.id);
    toast.success(`Deleted dispatch ${sale.invoiceNo}`);
  };

  const slipCustomer = slipSale ? partyById[slipSale.customerId] : undefined;
  const slipProduct = slipSale ? productById[slipSale.productId] : undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight">
            Stock Out (Deliveries)
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Track outgoing garment stock by customer, courier, SKU, and salesperson.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExportPDF}
            className="rounded-xl text-xs sm:text-sm"
          >
            <Download className="h-4 w-4 mr-1.5" />
            Export PDF
          </Button>
          {canEdit && (
            <Button
              onClick={() => setNewSaleOpen(true)}
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs sm:text-sm"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Record Stock Out
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Total Stock Out
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-peach-soft text-peach">
              <PackageMinus className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate">
            {kpis.totalOut} pcs
          </p>
        </div>

        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Total Dispatches
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate">
            {kpis.totalDispatches}
          </p>
        </div>

        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Unique SKUs Moved
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-foreground">
              <Boxes className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate">
            {kpis.uniqueSkus}
          </p>
        </div>

        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Active Customers
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate">
            {kpis.activeCustomers}
          </p>
        </div>
      </div>

      {/* Courier Breakdown & Dispatches Card */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {activeTab === 'daily' ? (
                <Calendar className="h-4 w-4 text-muted-foreground" />
              ) : (
                <Truck className="h-4 w-4 text-muted-foreground" />
              )}
              <h2 className="text-xs sm:text-sm font-semibold">
                {activeTab === 'daily'
                  ? 'Daily Stock Out Totals'
                  : `Courier Dispatch Breakdown${dateFilter ? ` — ${formatDate(dateFilter)}` : ''}`}
              </h2>
            </div>
            {activeTab === 'dispatches' && courierFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setCourierFilter('all')}
                className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
              >
                <X className="h-3.5 w-3.5" />
                Clear courier filter
              </button>
            )}
            {activeTab === 'daily' && dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
              >
                <X className="h-3.5 w-3.5" />
                Show all dates
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('dispatches');
                setCourierFilter('all');
              }}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                activeTab === 'dispatches' && courierFilter === 'all'
                  ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                  : 'bg-secondary/70 text-foreground border-transparent hover:border-border'
              }`}
            >
              <span>All Couriers</span>
              <span
                className={`tabular-nums px-1.5 py-0.5 rounded-md text-[11px] ${
                  activeTab === 'dispatches' && courierFilter === 'all'
                    ? 'bg-white/15 text-primary-foreground'
                    : 'bg-card text-muted-foreground'
                }`}
              >
                {courierSummary.totalDispatchedUnits} pcs
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                activeTab === 'daily'
                  ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                  : 'bg-secondary/70 text-foreground border-transparent hover:border-border'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>Daily Stock Out Totals</span>
              <span
                className={`tabular-nums px-1.5 py-0.5 rounded-md text-[11px] ${
                  activeTab === 'daily'
                    ? 'bg-white/15 text-primary-foreground'
                    : 'bg-card text-muted-foreground'
                }`}
              >
                {dailyStockOutTotals.length} {dailyStockOutTotals.length === 1 ? 'day' : 'days'}
              </span>
            </button>

            {courierSummary.byCourier.map((item) => {
              const active = activeTab === 'dispatches' && courierFilter === item.courier;
              return (
                <button
                  key={item.courier}
                  type="button"
                  onClick={() => {
                    setActiveTab('dispatches');
                    setCourierFilter(active ? 'all' : item.courier);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                    active
                      ? 'bg-lime text-foreground border-lime shadow-xs'
                      : 'bg-secondary/70 text-foreground border-transparent hover:border-border'
                  }`}
                >
                  <span>{item.courier}</span>
                  <span
                    className={`tabular-nums px-1.5 py-0.5 rounded-md text-[11px] ${
                      active ? 'bg-foreground/10 text-foreground' : 'bg-card text-muted-foreground'
                    }`}
                  >
                    {item.totalUnits} pcs
                  </span>
                </button>
              );
            })}

            {courierSummary.byCourier.length === 0 && (
              <span className="text-xs text-muted-foreground py-1">
                No courier dispatches recorded for this date.
              </span>
            )}
          </div>
        </div>

        {/* Tab Content inside Courier card */}
        {activeTab === 'daily' ? (
          <div className="border-t border-border/70 pt-4">
            <div className="overflow-x-auto -mx-4 px-4 sm:-mx-5 sm:px-5">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Date</TableHead>
                    <TableHead className="text-right">Dispatches</TableHead>
                    <TableHead>Couriers</TableHead>
                    <TableHead className="text-right">Total Stock Out</TableHead>
                    <TableHead className="text-right">Export</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {dailyStockOutTotals.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                        No daily stock out records yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    dailyStockOutTotals.map((day) => {
                      const active = dateFilter === day.date;
                      return (
                        <TableRow
                          key={day.date}
                          onClick={() => {
                            setDateFilter(active ? '' : day.date);
                            setActiveTab('dispatches');
                          }}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-lime-soft/60 hover:bg-lime-soft/80' : ''
                          }`}
                        >
                          <TableCell className="whitespace-nowrap font-medium text-xs sm:text-sm">
                            {formatDate(day.date)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-xs sm:text-sm text-muted-foreground">
                            {day.dispatches}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {day.couriers.map((c) => (
                                <span
                                  key={c}
                                  className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-secondary text-foreground"
                                >
                                  {c}
                                </span>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap tabular-nums">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-peach-soft text-peach">
                              −{day.units} pcs
                            </span>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 rounded-lg text-xs"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleExportDayPDF(day.date);
                              }}
                            >
                              <Download className="h-3.5 w-3.5 mr-1" />
                              Export Day PDF
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : (
          <div className="border-t border-border/70 pt-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="relative w-full lg:flex-1 lg:max-w-md">
                <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ref, customer, courier, tracking ID, SKU..."
                  className="pl-9 rounded-xl text-xs sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <div className="relative">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type="date"
                      aria-label="Filter by date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="pl-8 w-[155px] rounded-xl text-xs sm:text-sm"
                    />
                  </div>
                  {dateFilter && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDateFilter('')}
                      className="h-9 px-2.5 rounded-xl text-xs text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5 mr-1" />
                      Clear
                    </Button>
                  )}
                </div>

                <Select value={salespersonFilter} onValueChange={setSalespersonFilter}>
                  <SelectTrigger className="w-full sm:w-[180px] rounded-xl text-xs sm:text-sm">
                    <SelectValue placeholder="All Salespersons" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Salespersons</SelectItem>
                    {salespersons.map((sp) => (
                      <SelectItem key={sp} value={sp}>
                        {sp}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="overflow-x-auto -mx-4 px-4 sm:-mx-5 sm:px-5">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Date</TableHead>
                    <TableHead>Ref / Invoice No</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Product (Size / Color)</TableHead>
                    <TableHead className="text-right">Qty Out</TableHead>
                    <TableHead>Courier</TableHead>
                    <TableHead>Salesperson</TableHead>
                    <TableHead>Note</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSales.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                        No stock out dispatches match the current filter.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredSales.map((sale) => {
                      const customer = partyById[sale.customerId];
                      const product = productById[sale.productId];
                      const saleCourier = sale.courier?.trim() || 'Direct Pickup';
                      return (
                        <TableRow key={sale.id}>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatDate(sale.date)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-semibold text-xs">
                            {sale.invoiceNo}
                          </TableCell>
                          <TableCell className="min-w-[140px]">
                            <div className="font-medium text-sm">
                              {customer?.name ?? 'Walk-in Customer'}
                            </div>
                            {customer?.shopName && (
                              <div className="text-xs text-muted-foreground">{customer.shopName}</div>
                            )}
                          </TableCell>
                          <TableCell className="min-w-[180px]">
                            <div className="font-medium text-sm">
                              {product?.name ?? sale.productId}
                            </div>
                            {product && (
                              <div className="text-xs text-muted-foreground">
                                {product.code} • {product.size} / {product.color}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap tabular-nums">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-peach-soft text-peach">
                              −{sale.quantity} pcs
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-secondary text-foreground">
                              <Truck className="h-3 w-3 text-muted-foreground" />
                              {saleCourier}
                            </div>
                            {sale.trackingNo && (
                              <div className="mt-0.5 text-[11px] font-mono text-muted-foreground">
                                {sale.trackingNo}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs">
                            {sale.salesperson}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground max-w-[200px]">
                            {sale.note || '—'}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 rounded-lg"
                                title="View Dispatch Slip"
                                onClick={() => setSlipSale(sale)}
                              >
                                <FileText className="h-4 w-4" />
                              </Button>
                              {canEdit && (
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                                  title="Delete Dispatch"
                                  onClick={() => handleDelete(sale)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
                {filteredSales.length > 0 && (
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={4} className="font-semibold text-xs sm:text-sm">
                        Total Stock Out ({filteredSales.length} dispatch
                        {filteredSales.length === 1 ? '' : 'es'})
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums font-bold text-peach">
                        −{kpis.totalOut} pcs
                      </TableCell>
                      <TableCell colSpan={4} />
                    </TableRow>
                  </TableFooter>
                )}
              </Table>
            </div>
          </div>
        )}
      </div>

      {/* Record Stock Out Dialog */}
      <NewSaleDialog open={newSaleOpen} onOpenChange={setNewSaleOpen} />

      {/* Printable Dispatch Slip Modal (Quantity-only) */}
      <Dialog open={slipSale !== null} onOpenChange={(o) => !o && setSlipSale(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between pr-6">
              <span>Delivery Dispatch Slip</span>
              {slipSale && (
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-lime-soft text-foreground">
                  {slipSale.invoiceNo}
                </span>
              )}
            </DialogTitle>
            <DialogDescription>
              Printable stock dispatch challan for {state.company.name}
            </DialogDescription>
          </DialogHeader>

          {slipSale && (
            <div className="space-y-4 sm:space-y-5 rounded-2xl border border-border bg-card p-3.5 sm:p-5 text-sm">
              {/* Company & Dispatch Meta */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bar-dark text-xs font-bold text-white">
                      {state.company.logoText}
                    </span>
                    <div>
                      <h3 className="font-bold text-base leading-tight">{state.company.name}</h3>
                      <p className="text-xs text-muted-foreground">{state.company.tagline}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{state.company.address}</p>
                  <p className="text-xs text-muted-foreground">Phone: {state.company.phone}</p>
                </div>
                <div className="sm:text-right text-xs space-y-1">
                  <p className="font-semibold text-sm">{slipSale.invoiceNo}</p>
                  <p className="text-muted-foreground">Date: {formatDate(slipSale.date)}</p>
                  <p className="text-muted-foreground">
                    Courier:{' '}
                    <span className="font-medium text-foreground">
                      {slipSale.courier?.trim() || 'Direct Pickup'}
                    </span>
                  </p>
                  {slipSale.trackingNo && (
                    <p className="text-muted-foreground">
                      Tracking:{' '}
                      <span className="font-mono font-medium text-foreground">
                        {slipSale.trackingNo}
                      </span>
                    </p>
                  )}
                  <p className="text-muted-foreground">Salesperson: {slipSale.salesperson}</p>
                </div>
              </div>

              {/* Customer Info */}
              <div className="rounded-xl bg-secondary/60 p-3 text-xs space-y-0.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Deliver To
                </p>
                <p className="font-semibold text-sm text-foreground">
                  {slipCustomer?.name ?? 'Walk-in Customer'}
                </p>
                {slipCustomer?.shopName && (
                  <p className="text-muted-foreground">{slipCustomer.shopName}</p>
                )}
                {slipCustomer?.mobile && (
                  <p className="text-muted-foreground">
                    {slipCustomer.mobile} • {slipCustomer.address}
                  </p>
                )}
              </div>

              {/* Line Item (Quantity Only) */}
              <div className="border border-border rounded-xl overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-secondary/70 text-muted-foreground">
                    <tr>
                      <th className="text-left p-2.5 font-medium">SKU</th>
                      <th className="text-left p-2.5 font-medium">Product</th>
                      <th className="text-left p-2.5 font-medium">Size / Color</th>
                      <th className="text-right p-2.5 font-medium">Qty Dispatched</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-t border-border">
                      <td className="p-2.5 font-mono text-muted-foreground">
                        {slipProduct?.code ?? '—'}
                      </td>
                      <td className="p-2.5 font-semibold text-foreground">
                        {slipProduct?.name ?? slipSale.productId}
                      </td>
                      <td className="p-2.5 text-muted-foreground">
                        {slipProduct ? `${slipProduct.size} / ${slipProduct.color}` : '—'}
                      </td>
                      <td className="p-2.5 text-right tabular-nums font-bold text-foreground">
                        {slipSale.quantity} pcs
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {slipSale.note && (
                <p className="text-xs text-muted-foreground border-t border-border pt-2">
                  Note: {slipSale.note}
                </p>
              )}

              {/* Signatory Footer */}
              <div className="grid grid-cols-2 gap-6 pt-6 text-xs text-muted-foreground">
                <div className="border-t border-border pt-1.5 text-center">Dispatched By</div>
                <div className="border-t border-border pt-1.5 text-center">Received By</div>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setSlipSale(null)}>
              Close
            </Button>
            <Button
              onClick={() => window.print()}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Printer className="h-4 w-4 mr-1.5" />
              Print Slip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
