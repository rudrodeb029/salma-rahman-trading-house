import React, { useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  Building2,
  Calendar,
  ClipboardCheck,
  Download,
  PackagePlus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useErp } from '@/store/erp-store';
import { exportToPDF, formatDate, todayISO } from '@/lib/format';
import { canMutate } from '@/lib/rbac';
import type { Purchase } from '@/types/erp';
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

function generateNextBillNo(purchases: Purchase[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  for (const p of purchases) {
    const match = p.billNo.match(/(\d+)$/);
    if (match?.[1]) {
      const n = Number(match[1]);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return `IN-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

export function PurchasesPage() {
  const { state, stockByProductId, addPurchase, deletePurchase } = useErp();
  const canEdit = canMutate(state.currentRole, 'purchases');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'supplier'),
    [state.parties],
  );

  // Form state
  const [date, setDate] = useState(todayISO());
  const [billNo, setBillNo] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (dialogOpen) {
      setDate(todayISO());
      setBillNo(generateNextBillNo(state.purchases));
      setSupplierId(suppliers[0]?.id ?? '');
      setProductId(state.products[0]?.id ?? '');
      setQuantity('10');
      setNote('');
    }
  }, [dialogOpen, suppliers, state.products, state.purchases]);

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

  const dailyStockInTotals = useMemo(() => {
    const byDate = new Map<string, { date: string; receipts: number; units: number }>();
    for (const p of state.purchases) {
      const existing = byDate.get(p.date);
      if (existing) {
        existing.receipts += 1;
        existing.units += p.quantity;
      } else {
        byDate.set(p.date, { date: p.date, receipts: 1, units: p.quantity });
      }
    }
    return Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [state.purchases]);

  const filteredPurchases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.purchases]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((p) => {
        if (dateFilter && p.date !== dateFilter) return false;
        if (supplierFilter !== 'all' && p.supplierId !== supplierFilter) return false;
        if (!q) return true;
        const sup = partyById[p.supplierId];
        const prod = productById[p.productId];
        return (
          p.billNo.toLowerCase().includes(q) ||
          (p.note?.toLowerCase().includes(q) ?? false) ||
          (sup?.name.toLowerCase().includes(q) ?? false) ||
          (sup?.shopName.toLowerCase().includes(q) ?? false) ||
          (prod?.name.toLowerCase().includes(q) ?? false) ||
          (prod?.code.toLowerCase().includes(q) ?? false)
        );
      });
  }, [state.purchases, search, supplierFilter, dateFilter, partyById, productById]);

  const kpis = useMemo(() => {
    let totalStockIn = 0;
    const skuSet = new Set<string>();
    const supSet = new Set<string>();
    for (const p of filteredPurchases) {
      totalStockIn += p.quantity;
      skuSet.add(p.productId);
      supSet.add(p.supplierId);
    }
    return {
      totalStockIn,
      totalReceipts: filteredPurchases.length,
      uniqueSkus: skuSet.size,
      activeSuppliers: supSet.size,
    };
  }, [filteredPurchases]);

  const qtyNum = Math.max(0, Number(quantity) || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) {
      toast.error('Please select a supplier.');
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

    const created = addPurchase({
      date,
      billNo: billNo.trim() || generateNextBillNo(state.purchases),
      supplierId,
      productId,
      quantity: qtyNum,
      note: note.trim() || undefined,
    });

    toast.success(`Stock In ${created.billNo} recorded (+${created.quantity} pcs)`);
    setDialogOpen(false);
  };

  const exportPurchasesList = (
    items: Purchase[],
    opts: { filename: string; title: string; subtitle: string },
  ) => {
    const totalUnits = items.reduce((sum, p) => sum + p.quantity, 0);
    const uniqueSkus = new Set(items.map((p) => p.productId)).size;
    const uniqueSuppliers = new Set(items.map((p) => p.supplierId)).size;
    const rows: (string | number)[][] = items.map((p) => {
      const sup = partyById[p.supplierId];
      const prod = productById[p.productId];
      return [
        formatDate(p.date),
        p.billNo,
        sup ? `${sup.name} (${sup.shopName})` : p.supplierId,
        prod ? `${prod.code} - ${prod.name}` : p.productId,
        prod ? `${prod.size} / ${prod.color}` : '',
        `+${p.quantity} pcs`,
        p.note ?? '',
      ];
    });
    if (items.length > 0) {
      rows.push(['TOTAL', `${items.length} receipt(s)`, '', '', '', `+${totalUnits} pcs`, '']);
    }

    exportToPDF({
      filename: opts.filename,
      title: opts.title,
      subtitle: opts.subtitle,
      headers: [
        'Date',
        'Ref / Bill No',
        'Supplier',
        'Product',
        'Size / Color',
        'Qty In',
        'Note',
      ],
      rows,
      company: state.company,
      summary: [
        { label: 'Total Stock In', value: `+${totalUnits} pcs`, tone: 'success' },
        { label: 'Total Receipts', value: String(items.length) },
        { label: 'Unique SKUs Restocked', value: String(uniqueSkus) },
        { label: 'Active Suppliers', value: String(uniqueSuppliers) },
      ],
      orientation: 'landscape',
    });
  };

  const handleExportPDF = () => {
    const scopeParts: string[] = [`${filteredPurchases.length} receipt(s)`];
    if (dateFilter) scopeParts.push(`Date: ${formatDate(dateFilter)}`);
    exportPurchasesList(filteredPurchases, {
      filename: `stock-in-register-${dateFilter || todayISO()}`,
      title: dateFilter
        ? `Stock In (Received) — ${formatDate(dateFilter)}`
        : 'Stock In (Received) Register',
      subtitle: `${scopeParts.join(' • ')} • Pure unit quantities`,
    });
    toast.success(`Opened Stock In PDF (${filteredPurchases.length} receipts)`);
  };

  const handleExportDayPDF = (dayDate: string) => {
    const dayItems = state.purchases.filter((p) => p.date === dayDate);
    exportPurchasesList(dayItems, {
      filename: `stock-in-${dayDate}`,
      title: `Daily Stock In Report — ${formatDate(dayDate)}`,
      subtitle: `${dayItems.length} receipt(s) on ${formatDate(dayDate)} • Pure unit quantities`,
    });
    toast.success(`Opened Stock In PDF for ${formatDate(dayDate)}`);
  };

  const handleDelete = (purchase: Purchase) => {
    deletePurchase(purchase.id);
    toast.success(`Deleted stock receipt ${purchase.billNo}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight">
            Stock In (Received)
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Track incoming garment stock from factories and suppliers.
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
              onClick={() => setDialogOpen(true)}
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs sm:text-sm"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add Stock In
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Total Stock In
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <PackagePlus className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate text-success">
            +{kpis.totalStockIn} pcs
          </p>
        </div>

        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Total Receipts
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <ClipboardCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate">
            {kpis.totalReceipts}
          </p>
        </div>

        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Unique SKUs Restocked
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
              Active Suppliers
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate">
            {kpis.activeSuppliers}
          </p>
        </div>
      </div>

      {/* Daily Stock In Totals */}
      {dailyStockInTotals.length > 0 && (
        <div className="card-surface p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-xs sm:text-sm font-semibold">Daily Stock In Totals</h2>
            </div>
            {dateFilter && (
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

          <div className="overflow-x-auto -mx-4 px-4 sm:-mx-5 sm:px-5">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Receipts</TableHead>
                  <TableHead className="text-right">Total Stock In</TableHead>
                  <TableHead className="text-right">Export</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyStockInTotals.map((day) => {
                  const active = dateFilter === day.date;
                  return (
                    <TableRow
                      key={day.date}
                      onClick={() => setDateFilter(active ? '' : day.date)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-lime-soft/60 hover:bg-lime-soft/80' : ''
                      }`}
                    >
                      <TableCell className="whitespace-nowrap font-medium text-xs sm:text-sm">
                        {formatDate(day.date)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-xs sm:text-sm text-muted-foreground">
                        {day.receipts}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-lime-soft text-success">
                          +{day.units} pcs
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
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Filters & Table */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative w-full lg:flex-1 lg:max-w-md">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ref, supplier, SKU, or note..."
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

            <Select value={supplierFilter} onValueChange={setSupplierFilter}>
              <SelectTrigger className="w-full sm:w-[200px] rounded-xl text-xs sm:text-sm">
                <SelectValue placeholder="All Suppliers" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Suppliers</SelectItem>
                {suppliers.map((sup) => (
                  <SelectItem key={sup.id} value={sup.id}>
                    {sup.name}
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
                <TableHead>Ref / Bill No</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Product (Size / Color)</TableHead>
                <TableHead className="text-right">Qty In</TableHead>
                <TableHead>Note</TableHead>
                {canEdit && <TableHead className="text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPurchases.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canEdit ? 7 : 6}
                    className="text-center py-10 text-muted-foreground"
                  >
                    No stock in receipts match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredPurchases.map((pur) => {
                  const supplier = partyById[pur.supplierId];
                  const product = productById[pur.productId];
                  return (
                    <TableRow key={pur.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDate(pur.date)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-semibold text-xs">
                        {pur.billNo}
                      </TableCell>
                      <TableCell className="min-w-[140px]">
                        <div className="font-medium text-sm">
                          {supplier?.name ?? pur.supplierId}
                        </div>
                        {supplier?.shopName && (
                          <div className="text-xs text-muted-foreground">{supplier.shopName}</div>
                        )}
                      </TableCell>
                      <TableCell className="min-w-[180px]">
                        <div className="font-medium text-sm">
                          {product?.name ?? pur.productId}
                        </div>
                        {product && (
                          <div className="text-xs text-muted-foreground">
                            {product.code} • {product.size} / {product.color}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-lime-soft text-success">
                          +{pur.quantity} pcs
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[240px]">
                        {pur.note || '—'}
                      </TableCell>
                      {canEdit && (
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                            title="Delete Receipt"
                            onClick={() => handleDelete(pur)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
            {filteredPurchases.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="font-semibold text-xs sm:text-sm">
                    Total Stock In ({filteredPurchases.length} receipt
                    {filteredPurchases.length === 1 ? '' : 's'})
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums font-bold text-success">
                    +{kpis.totalStockIn} pcs
                  </TableCell>
                  <TableCell colSpan={canEdit ? 2 : 1} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </div>

      {/* Add Stock In Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-lime text-foreground">
                <PackagePlus className="h-4 w-4" />
              </span>
              Record Stock In
            </DialogTitle>
            <DialogDescription>
              Log incoming garment units received from a factory or supplier.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="in-date">Date</Label>
                <Input
                  id="in-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="in-bill">Ref / Bill No.</Label>
                <Input
                  id="in-bill"
                  value={billNo}
                  onChange={(e) => setBillNo(e.target.value)}
                  placeholder="IN-2026-001"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="in-supplier">Supplier</Label>
                <Select value={supplierId} onValueChange={setSupplierId}>
                  <SelectTrigger id="in-supplier">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((sup) => (
                      <SelectItem key={sup.id} value={sup.id}>
                        {sup.name} ({sup.shopName})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="in-qty">Quantity In (pcs)</Label>
                <Input
                  id="in-qty"
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="in-product">Product SKU</Label>
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger id="in-product">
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

            <div className="space-y-1.5">
              <Label htmlFor="in-note">Note (Optional)</Label>
              <Input
                id="in-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Lot details, factory challan reference, or remark..."
              />
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                className="bg-primary text-primary-foreground hover:bg-primary/90"
              >
                Save Stock In (+{qtyNum} pcs)
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
