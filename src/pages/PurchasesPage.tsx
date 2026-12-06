import React, { useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  Building2,
  Calendar,
  Check,
  ChevronDown,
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
import {
  ALL_GARMENT_OPTIONS,
  PRODUCT_CATEGORIES,
} from '@/lib/garment-presets';
import type { GarmentOption } from '@/lib/garment-presets';
import { canMutate } from '@/lib/rbac';
import type { ProductCategory, Purchase } from '@/types/erp';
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
  const { state, stockByProductId, addProduct, addPurchase, deletePurchase } = useErp();
  const canEdit = canMutate(state.currentRole, 'purchases');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'supplier'),
    [state.parties],
  );

  // Form state (mirrors Add New Product card)
  const [date, setDate] = useState(todayISO());
  const [cnNumber, setCnNumber] = useState('');
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState<ProductCategory>('T-Shirt');
  const [quantity, setQuantity] = useState('0');
  const [note, setNote] = useState('');
  const [nameDropdownOpen, setNameDropdownOpen] = useState(false);

  useEffect(() => {
    if (dialogOpen) {
      setDate(todayISO());
      setCnNumber('');
      setProductName('');
      setProductCategory('T-Shirt');
      setQuantity('0');
      setNote('');
      setNameDropdownOpen(false);
    }
  }, [dialogOpen]);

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

  const filteredGarmentOptions = useMemo(() => {
    const q = productName.trim().toLowerCase();
    if (!q) return ALL_GARMENT_OPTIONS;
    const isExactMatch = ALL_GARMENT_OPTIONS.some((opt) => opt.name.toLowerCase() === q);
    if (isExactMatch) return ALL_GARMENT_OPTIONS;
    const matches = ALL_GARMENT_OPTIONS.filter(
      (opt) =>
        opt.name.toLowerCase().includes(q) ||
        opt.category.toLowerCase().includes(q) ||
        (opt.parentGroup?.toLowerCase().includes(q) ?? false),
    );
    return matches.length > 0 ? matches : ALL_GARMENT_OPTIONS;
  }, [productName]);

  const selectedProductStock = useMemo(() => {
    const nameKey = productName.trim().toLowerCase();
    let productTotal = 0;
    let categoryTotal = 0;
    for (const p of state.products) {
      const qty = stockByProductId[p.id]?.currentStock ?? p.openingStock;
      if (p.category === productCategory) {
        categoryTotal += qty;
      }
      if (nameKey && p.name.toLowerCase() === nameKey) {
        productTotal += qty;
      }
    }
    return { productTotal, categoryTotal };
  }, [state.products, stockByProductId, productName, productCategory]);

  const isDuplicateCn = useMemo(() => {
    const trimmed = cnNumber.trim().toLowerCase();
    if (!trimmed) return false;
    return state.products.some((p) => p.code.toLowerCase() === trimmed);
  }, [cnNumber, state.products]);

  const selectGarmentOption = (option: GarmentOption) => {
    setProductName(option.name);
    setProductCategory(option.category);
    setNameDropdownOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = cnNumber.trim().toUpperCase();
    const trimmedName = productName.trim();

    if (!trimmedCode || !trimmedName) {
      toast.error('Please enter a new CN Number and Product Name.');
      return;
    }
    if (isDuplicateCn) {
      toast.error(`CN Number "${trimmedCode}" already exists. Please enter a new CN Number.`);
      return;
    }
    if (qtyNum <= 0) {
      toast.error('Stock quantity must be greater than 0.');
      return;
    }

    const createdProd = addProduct({
      date: date || todayISO(),
      code: trimmedCode,
      name: trimmedName,
      category: productCategory,
      unit: 'piece',
      openingStock: 0,
      lowStockLimit: 15,
    });

    const created = addPurchase({
      date: date || todayISO(),
      billNo: generateNextBillNo(state.purchases),
      supplierId: suppliers[0]?.id ?? '',
      productId: createdProd.id,
      quantity: qtyNum,
      note: note.trim() || undefined,
    });

    toast.success(`Stock In ${trimmedCode} recorded (+${created.quantity} pcs)`);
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
        `+${p.quantity} pcs`,
        p.note ?? '',
      ];
    });
    if (items.length > 0) {
      rows.push(['TOTAL', `${items.length} receipt(s)`, '', '', `+${totalUnits} pcs`, '']);
    }

    exportToPDF({
      filename: opts.filename,
      title: opts.title,
      subtitle: opts.subtitle,
      headers: [
        'Date',
        'Ref / Bill No',
        'Supplier',
        'Product (CN Number)',
        'Qty In',
        'Note',
      ],
      rows,
      company: state.company,
      summary: [
        { label: 'Total Stock In', value: `+${totalUnits} pcs`, tone: 'success' },
        { label: 'Total Receipts', value: String(items.length) },
        { label: 'Unique Products Restocked', value: String(uniqueSkus) },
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
              Unique Products Restocked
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
              placeholder="Search ref, supplier, CN number, or note..."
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
                <TableHead>Product (CN Number)</TableHead>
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
                            {product.code} • {product.category}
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
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto rounded-3xl border-border bg-card p-4 sm:max-w-2xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold sm:text-xl">
              Add Stock In
            </DialogTitle>
            <DialogDescription className="sr-only">
              Record incoming garment stock received from a supplier.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="in-cn">CN Number *</Label>
                <Input
                  id="in-cn"
                  value={cnNumber}
                  onChange={(e) => setCnNumber(e.target.value)}
                  placeholder="Enter new CN number..."
                  className={`rounded-xl font-mono uppercase ${
                    isDuplicateCn ? 'border-destructive focus-visible:ring-destructive' : ''
                  }`}
                  required
                />
                {isDuplicateCn && (
                  <p className="text-[11px] font-medium text-destructive">
                    CN Number already exists — enter a new one.
                  </p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="in-product-name">Product Name *</Label>
                <div className="relative">
                  <Input
                    id="in-product-name"
                    value={productName}
                    onFocus={() => setNameDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setNameDropdownOpen(false), 150)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setNameDropdownOpen(false);
                    }}
                    onChange={(e) => {
                      setProductName(e.target.value);
                      setNameDropdownOpen(true);
                    }}
                    placeholder="Select or type product name..."
                    autoComplete="off"
                    className="rounded-xl pr-9"
                    required
                  />
                  <button
                    type="button"
                    aria-label="Toggle product list"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setNameDropdownOpen((open) => !open)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${
                        nameDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {nameDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg">
                      {filteredGarmentOptions.map((option) => {
                        const selected =
                          productName.trim().toLowerCase() === option.name.toLowerCase();
                        return (
                          <button
                            key={option.name}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => selectGarmentOption(option)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors sm:text-sm ${
                              selected
                                ? 'bg-primary text-primary-foreground'
                                : 'text-foreground hover:bg-secondary'
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              {selected ? (
                                <Check className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <span className="h-3.5 w-3.5 shrink-0" />
                              )}
                              <span className="truncate font-medium">{option.name}</span>
                              {option.parentGroup && option.name !== option.parentGroup && (
                                <span
                                  className={`text-[10px] ${
                                    selected
                                      ? 'text-primary-foreground/80'
                                      : 'text-muted-foreground'
                                  }`}
                                >
                                  ({option.parentGroup})
                                </span>
                              )}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                selected
                                  ? 'bg-primary-foreground/20 text-primary-foreground'
                                  : 'bg-secondary text-muted-foreground'
                              }`}
                            >
                              {option.category}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="in-date">Date *</Label>
                <Input
                  id="in-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="in-type">Type *</Label>
                <select
                  id="in-type"
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value as ProductCategory)}
                  className="flex h-9 w-full rounded-xl border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="in-unit">Unit</Label>
                <Input
                  id="in-unit"
                  value="Piece (pcs)"
                  readOnly
                  className="rounded-xl bg-secondary/40 text-muted-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <Label htmlFor="in-qty">Stock *</Label>
                  <span className="rounded-full bg-lime-soft px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                    {productName.trim()
                      ? `${productName.trim()} (${productCategory}): ${selectedProductStock.productTotal.toLocaleString('en-IN')} pcs`
                      : `${productCategory}: ${selectedProductStock.categoryTotal.toLocaleString('en-IN')} pcs`}
                  </span>
                </div>
                <Input
                  id="in-qty"
                  type="number"
                  min={1}
                  step="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="rounded-xl tabular-nums"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="in-note">Note (Optional)</Label>
                <Input
                  id="in-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Challan or remark..."
                  className="rounded-xl"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                className="rounded-full"
              >
                Cancel
              </Button>
              <Button type="submit" className="rounded-full px-6">
                Save Stock In
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
