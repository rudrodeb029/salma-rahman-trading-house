import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Download,
  Edit2,
  Eye,
  Layers,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { DateWithTimeAgo } from '@/components/ui/added-time';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ALL_GARMENT_OPTIONS,
  formatUnitDisplay,
  PRODUCT_CATEGORIES,
} from '@/lib/garment-presets';
import type { GarmentOption } from '@/lib/garment-presets';
import { exportToPDF, formatDate, todayISO } from '@/lib/format';
import { canMutate } from '@/lib/rbac';
import { useErp } from '@/store/erp-store';
import type { Product, ProductCategory, ProductUnit } from '@/types/erp';

const CATEGORIES = PRODUCT_CATEGORIES;

interface ProductFormState {
  date: string;
  bookingDate: string;
  code: string;
  name: string;
  category: ProductCategory;
  unit: ProductUnit;
  lowStockLimit: string;
  openingStock: string;
}

const EMPTY_FORM: ProductFormState = {
  date: '',
  bookingDate: '',
  code: '',
  name: '',
  category: 'T-Shirt',
  unit: 'piece',
  lowStockLimit: '15',
  openingStock: '0',
};

function getCategoryPillClass(category: ProductCategory): string {
  switch (category) {
    case 'T-Shirt':
      return 'bg-lime-soft text-foreground border-lime/40';
    case 'Shirt':
      return 'bg-secondary text-foreground border-border';
    case 'Pant':
      return 'bg-peach-soft text-peach border-peach/20';
  }
}

export function ProductsPage() {
  const { state, stockTotals, stockByProductId, addProduct, updateProduct, deleteProduct } =
    useErp();

  const canEdit = canMutate(state.currentRole, 'products');

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [bookingFilter, setBookingFilter] = useState<'all' | 'due' | 'paid'>('all');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [nameDropdownOpen, setNameDropdownOpen] = useState(false);
  const [inlineQty, setInlineQty] = useState('1');
  const [selectedItems, setSelectedItems] = useState<
    Array<{
      id: string;
      cnNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }>
  >([]);

  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const kpis = useMemo(() => {
    const categoryCounts: Record<ProductCategory, number> = {
      'T-Shirt': 0,
      Shirt: 0,
      Pant: 0,
    };

    let dueBookings = 0;
    let paidBookings = 0;

    for (const product of state.products) {
      categoryCounts[product.category] += 1;
      if (product.bookingDate || product.bookingStatus) {
        if (product.bookingStatus === 'paid') paidBookings += 1;
        else dueBookings += 1;
      }
    }

    return {
      totalSkus: state.products.length,
      categoryCounts,
      dueBookings,
      paidBookings,
    };
  }, [state.products]);

  const handleToggleBookingPaid = (product: Product) => {
    const isCurrentlyPaid = product.bookingStatus === 'paid';
    const nextStatus = isCurrentlyPaid ? 'due' : 'paid';
    updateProduct(product.id, { bookingStatus: nextStatus });
    toast.success(
      nextStatus === 'paid'
        ? `Marked CN ${product.code} booking as Paid`
        : `Marked CN ${product.code} booking as Due`,
    );
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      if (dateFilter && p.date !== dateFilter) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (bookingFilter !== 'all') {
        const hasBooking = Boolean(p.bookingDate || p.bookingStatus);
        if (!hasBooking) return false;
        const isPaid = p.bookingStatus === 'paid';
        if (bookingFilter === 'paid' && !isPaid) return false;
        if (bookingFilter === 'due' && isPaid) return false;
      }
      const summary = stockByProductId[p.id];
      const currentStock = summary ? summary.currentStock : p.openingStock;
      const isLow = currentStock <= p.lowStockLimit;
      if (lowStockOnly && !isLow) return false;
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.date?.toLowerCase().includes(q) ?? false) ||
        (p.bookingDate?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    state.products,
    stockByProductId,
    search,
    dateFilter,
    categoryFilter,
    bookingFilter,
    lowStockOnly,
  ]);

  const openAddDialog = () => {
    setEditingProduct(null);
    setForm({
      ...EMPTY_FORM,
      date: todayISO(),
      code: '',
    });
    setFormError(null);
    setNameDropdownOpen(false);
    setInlineQty('1');
    setSelectedItems([]);
    setDialogOpen(true);
  };

  const openEditDialog = (product: Product) => {
    setEditingProduct(product);
    setForm({
      date: product.date || todayISO(),
      bookingDate: product.bookingDate || '',
      code: product.code,
      name: product.name,
      category: product.category,
      unit: 'piece',
      lowStockLimit: String(product.lowStockLimit),
      openingStock: String(product.openingStock),
    });
    setFormError(null);
    setNameDropdownOpen(false);
    setInlineQty('1');
    setSelectedItems([]);
    setDialogOpen(true);
  };

  const filteredGarmentOptions = useMemo(() => {
    const q = form.name.trim().toLowerCase();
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
  }, [form.name]);

  const selectGarmentOption = (option: GarmentOption) => {
    setForm((prev) => ({
      ...prev,
      name: option.name,
      category: option.category,
    }));
    setNameDropdownOpen(false);
  };

  const handleQueueCurrentProduct = () => {
    const stampedCn = form.code.trim().toUpperCase();
    if (!stampedCn) {
      toast.error('Please enter a CN Number before adding a product.');
      setFormError('Please enter a CN Number before adding a product.');
      document.getElementById('cn-number')?.focus();
      return;
    }
    const existsInCatalog = state.products.some(
      (p) => p.code.toLowerCase() === stampedCn.toLowerCase(),
    );
    if (existsInCatalog) {
      toast.error(`CN Number "${stampedCn}" already exists. Use a unique CN Number.`);
      setFormError(`CN Number "${stampedCn}" already exists. Use a unique CN Number.`);
      document.getElementById('cn-number')?.focus();
      return;
    }
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setFormError('Please select or type a product name before ticking.');
      return;
    }
    const parsedQty = Number(inlineQty);
    if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      setFormError('Quantity must be a valid non-negative number.');
      return;
    }
    const qty = Math.floor(parsedQty);
    const itemKey = `${stampedCn}::${trimmedName.toLowerCase()}`;

    setSelectedItems((prev) => {
      const existingIndex = prev.findIndex(
        (item) =>
          item.cnNumber.toUpperCase() === stampedCn &&
          item.name.toLowerCase() === trimmedName.toLowerCase(),
      );
      if (existingIndex >= 0) {
        return prev.map((item, idx) =>
          idx === existingIndex
            ? {
                ...item,
                quantity: item.quantity + qty,
                category: form.category,
              }
            : item,
        );
      }
      return [
        ...prev,
        {
          id: itemKey,
          cnNumber: stampedCn,
          name: trimmedName,
          category: form.category,
          quantity: qty,
        },
      ];
    });
    setForm((prev) => ({
      ...prev,
      name: '',
    }));
    setInlineQty('1');
    setFormError(null);
    setNameDropdownOpen(false);
  };

  const selectedProductStock = useMemo(() => {
    const nameKey = form.name.trim().toLowerCase();
    let productTotal = 0;
    let categoryTotal = 0;
    for (const p of state.products) {
      const qty = stockByProductId[p.id]?.currentStock ?? p.openingStock;
      if (p.category === form.category) {
        categoryTotal += qty;
      }
      if (nameKey && p.name.toLowerCase() === nameKey) {
        productTotal += qty;
      }
    }
    return { productTotal, categoryTotal };
  }, [state.products, stockByProductId, form.name, form.category]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const lowStockLimit = Number(form.lowStockLimit);

    if (!Number.isFinite(lowStockLimit) || lowStockLimit < 0) {
      setFormError('Low stock limit must be a valid non-negative number.');
      return;
    }

    if (editingProduct) {
      const code = form.code.trim().toUpperCase();
      const name = form.name.trim();
      const openingStock = Number(form.openingStock);

      if (!code || !name) {
        setFormError('CN Number and product name are required.');
        return;
      }

      const duplicateCode = state.products.some(
        (p) => p.code.toLowerCase() === code.toLowerCase() && p.id !== editingProduct.id,
      );
      if (duplicateCode) {
        setFormError(`CN Number "${code}" already exists. Use a unique CN Number.`);
        return;
      }

      if (!Number.isFinite(openingStock) || openingStock < 0) {
        setFormError('Stock must be a valid non-negative number.');
        return;
      }

      const resolvedBookingDate = form.bookingDate.trim() || undefined;
      updateProduct(editingProduct.id, {
        date: form.date || todayISO(),
        bookingDate: resolvedBookingDate,
        bookingStatus: resolvedBookingDate ? editingProduct.bookingStatus ?? 'due' : undefined,
        code,
        name,
        category: form.category,
        unit: 'piece',
        lowStockLimit,
        openingStock,
      });
      toast.success(`Updated CN ${code} (${name})`);
      setDialogOpen(false);
      setEditingProduct(null);
      return;
    }

    // Create mode: support multiple queued products + optional active input
    const existingCatalogCodes = new Set<string>(
      state.products.map((p) => p.code.toUpperCase()),
    );
    const batch: Array<{
      cnNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }> = selectedItems.map((item) => ({
      cnNumber: item.cnNumber.trim().toUpperCase(),
      name: item.name,
      category: item.category,
      quantity: Math.max(0, Math.floor(item.quantity)),
    }));

    const activeName = form.name.trim();
    if (activeName) {
      const activeCode = form.code.trim().toUpperCase();
      if (!activeCode) {
        toast.error('Please enter a CN Number before saving.');
        setFormError('CN Number is required.');
        document.getElementById('cn-number')?.focus();
        return;
      }
      if (existingCatalogCodes.has(activeCode)) {
        toast.error(`CN Number "${activeCode}" already exists. Use a unique CN Number.`);
        setFormError(`CN Number "${activeCode}" already exists. Use a unique CN Number.`);
        document.getElementById('cn-number')?.focus();
        return;
      }
      const stockNum = Number(inlineQty) || 0;
      if (!Number.isFinite(stockNum) || stockNum < 0) {
        setFormError('Stock must be a valid non-negative number.');
        return;
      }
      const existingIdx = batch.findIndex(
        (item) =>
          item.cnNumber.toUpperCase() === activeCode &&
          item.name.toLowerCase() === activeName.toLowerCase(),
      );
      const existingItem = existingIdx >= 0 ? batch[existingIdx] : undefined;
      if (existingItem) {
        batch[existingIdx] = {
          ...existingItem,
          quantity: existingItem.quantity + Math.max(0, Math.floor(stockNum)),
        };
      } else {
        batch.push({
          cnNumber: activeCode,
          name: activeName,
          category: form.category,
          quantity: Math.max(0, Math.floor(stockNum)),
        });
      }
    }

    if (batch.length === 0) {
      if (!form.code.trim()) {
        toast.error('Please enter a CN Number before adding a product.');
        setFormError('CN Number and product name are required.');
        document.getElementById('cn-number')?.focus();
        return;
      }
      setFormError('Please select or enter at least one product.');
      return;
    }

    const resolvedDate = form.date || todayISO();
    const resolvedBookingDate = form.bookingDate.trim() || undefined;
    for (const item of batch) {
      addProduct({
        date: resolvedDate,
        bookingDate: resolvedBookingDate,
        bookingStatus: resolvedBookingDate ? 'due' : undefined,
        code: item.cnNumber,
        name: item.name,
        category: item.category,
        unit: 'piece',
        lowStockLimit,
        openingStock: item.quantity,
      });
    }

    if (batch.length === 1) {
      toast.success(`Added CN ${batch[0]!.cnNumber} (${batch[0]!.name})`);
    } else {
      const totalQty = batch.reduce((sum, i) => sum + i.quantity, 0);
      toast.success(`Added ${batch.length} products (${totalQty.toLocaleString('en-IN')} pcs total)`);
    }

    setDialogOpen(false);
    setEditingProduct(null);
    setSelectedItems([]);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    deleteProduct(deleteTarget.id);
    toast.success(`Deleted CN ${deleteTarget.code} (${deleteTarget.name})`);
    setDeleteTarget(null);
  };

  const handleExportPDF = () => {
    const headers = [
      'Date',
      'Booking Date',
      'Payment',
      'CN Number',
      'Product',
      'Type',
      'Unit',
      'Stock',
      'Current Stock',
      'Low Limit',
      'Status',
    ];

    const rows = filteredProducts.map((p) => {
      const summary = stockByProductId[p.id];
      const current = summary ? summary.currentStock : p.openingStock;
      const status =
        current <= 0 ? 'Out of Stock' : current <= p.lowStockLimit ? 'Low Stock' : 'Healthy';
      const hasBooking = Boolean(p.bookingDate || p.bookingStatus);
      const paymentLabel = hasBooking ? (p.bookingStatus === 'paid' ? 'Paid' : 'Due') : '—';
      return [
        p.date ? formatDate(p.date) : '—',
        p.bookingDate ? formatDate(p.bookingDate) : '—',
        paymentLabel,
        p.code,
        p.name,
        p.category,
        formatUnitDisplay(),
        p.openingStock,
        current,
        p.lowStockLimit,
        status,
      ];
    });

    exportToPDF({
      filename: dateFilter ? `products-catalog-${dateFilter}` : `products-catalog-${todayISO()}`,
      title: dateFilter
        ? `Products & Stock Catalog — ${formatDate(dateFilter)}`
        : 'Products & Stock Catalog',
      subtitle: dateFilter
        ? `${rows.length} garment product(s) dated ${formatDate(dateFilter)}`
        : `${rows.length} garment product(s) tracked by CN Number`,
      headers,
      rows,
      company: state.company,
      summary: [
        { label: 'Total Products', value: String(kpis.totalSkus) },
        {
          label: 'Total Stock On Hand',
          value: `${stockTotals.currentStock.toLocaleString('en-IN')} pcs`,
        },
        {
          label: 'Low Stock Products',
          value: String(stockTotals.lowStockCount),
          tone: stockTotals.lowStockCount > 0 ? 'danger' : 'success',
        },
        {
          label: 'Out of Stock',
          value: String(stockTotals.outOfStockCount),
          tone: stockTotals.outOfStockCount > 0 ? 'danger' : 'success',
        },
      ],
      orientation: 'landscape',
    });
    toast.success(`Opened Products Catalog PDF (${rows.length} products)`);
  };

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl lg:text-3xl">
            Products &amp; Stock Catalog
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Track each garment product by its CN number, category, and live stock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="date"
                aria-label="Filter products by date"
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
          {canEdit && (
            <Button
              onClick={openAddDialog}
              className="h-9 rounded-full bg-primary px-4 text-xs text-primary-foreground hover:bg-primary/90 sm:px-5 sm:text-sm"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              Add Product
            </Button>
          )}
        </div>
      </div>

      {/* Read-Only Banner for Salesperson */}
      {!canEdit && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 sm:items-center sm:gap-3 sm:px-4 sm:py-3 sm:text-sm">
          <Eye className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:mt-0" />
          <span>
            <strong className="font-semibold">View-only catalog mode:</strong> Salesperson access
            displays garment products and live stock availability. Catalog edits are restricted to
            Owner and Manager roles.
          </span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-surface flex min-w-0 flex-col justify-between p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Total Products
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-foreground sm:h-9 sm:w-9">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="truncate text-xl font-bold tracking-tight tabular-nums text-foreground sm:text-2xl">
              {kpis.totalSkus}
            </span>
          </div>
        </div>

        <div className="card-surface flex min-w-0 flex-col justify-between p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Types
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground sm:h-9 sm:w-9">
              <Layers className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="truncate text-xl font-bold tracking-tight tabular-nums text-foreground sm:text-2xl">
              3
            </span>
            <div className="flex flex-wrap items-center gap-1 text-[10px] font-medium">
              <span className="rounded-full bg-lime-soft px-2 py-0.5 text-foreground">
                T-Shirt: {kpis.categoryCounts['T-Shirt']}
              </span>
              <span className="rounded-full bg-secondary px-2 py-0.5 text-foreground">
                Shirt: {kpis.categoryCounts.Shirt}
              </span>
              <span className="rounded-full bg-peach-soft px-2 py-0.5 text-peach">
                Pant: {kpis.categoryCounts.Pant}
              </span>
            </div>
          </div>
        </div>

        <div className="card-surface flex min-w-0 flex-col justify-between p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Total Stock On Hand
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success sm:h-9 sm:w-9">
              <Boxes className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="truncate text-xl font-bold tracking-tight tabular-nums text-foreground sm:text-2xl">
              {stockTotals.currentStock.toLocaleString('en-IN')} pcs
            </span>
          </div>
        </div>

        <div className="card-surface flex min-w-0 flex-col justify-between p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Low Stock Products
            </span>
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-9 sm:w-9 ${
                stockTotals.lowStockCount > 0
                  ? 'bg-peach-soft text-peach'
                  : 'bg-lime-soft text-success'
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`truncate text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${
                stockTotals.lowStockCount > 0 ? 'text-peach' : 'text-success'
              }`}
            >
              {stockTotals.lowStockCount}
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar + Table Card */}
      <div className="card-surface overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border/70 p-3.5 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search CN number, product name, type..."
              className="h-9 w-full rounded-full border-border bg-secondary/50 pl-10 pr-4 text-xs sm:h-10 sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {(['All', ...CATEGORIES] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground'
                  }`}
                >
                  {cat}
                </button>
              );
            })}

            <div className="mx-1 hidden h-5 w-px bg-border sm:block" />

            <button
              type="button"
              onClick={() => setBookingFilter((prev) => (prev === 'due' ? 'all' : 'due'))}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 ${
                bookingFilter === 'due'
                  ? 'border-peach/40 bg-peach-soft text-peach shadow-sm'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              Booking Due
              {kpis.dueBookings > 0 && (
                <span className="ml-0.5 rounded-full bg-peach/15 px-1.5 py-0.2 text-[10px] font-semibold">
                  {kpis.dueBookings}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setBookingFilter((prev) => (prev === 'paid' ? 'all' : 'paid'))}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 ${
                bookingFilter === 'paid'
                  ? 'border-lime/40 bg-lime-soft text-success shadow-sm'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              Booking Paid
              {kpis.paidBookings > 0 && (
                <span className="ml-0.5 rounded-full bg-success/15 px-1.5 py-0.2 text-[10px] font-semibold">
                  {kpis.paidBookings}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setLowStockOnly((prev) => !prev)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all sm:px-3.5 ${
                lowStockOnly
                  ? 'border-peach/40 bg-peach-soft text-peach shadow-sm'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              Low Stock Only
              {stockTotals.lowStockCount > 0 && (
                <span className="ml-0.5 rounded-full bg-peach/15 px-1.5 py-0.2 text-[10px] font-semibold">
                  {stockTotals.lowStockCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Products Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-border/70 bg-secondary/40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:text-xs">
                <th className="px-3.5 py-3 sm:px-5 sm:py-3.5">Date</th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5">CN Number</th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5">Product</th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5">Type</th>
                <th className="px-2.5 py-3 sm:px-3 sm:py-3.5">Unit</th>
                <th className="px-3 py-3 text-right sm:px-4 sm:py-3.5">Stock</th>
                <th className="px-3 py-3 text-right sm:px-4 sm:py-3.5">Current Stock</th>
                <th className="px-3 py-3 text-right sm:px-4 sm:py-3.5">Low Limit</th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5">Booking</th>
                <th className="px-3 py-3 sm:px-4 sm:py-3.5">Status</th>
                {canEdit && <th className="px-3.5 py-3 text-right sm:px-5 sm:py-3.5">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 11 : 10}
                    className="px-4 py-12 text-center text-muted-foreground sm:px-6 sm:py-14"
                  >
                    <Package className="mx-auto mb-2 h-8 w-8 opacity-40" />
                    <p className="font-medium text-foreground">No matching products found</p>
                    <p className="mt-1 text-xs">
                      Try adjusting your search query or category filter.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const summary = stockByProductId[product.id];
                  const currentStock = summary ? summary.currentStock : product.openingStock;
                  const isOut = summary ? summary.isOutOfStock : currentStock <= 0;
                  const isLow = !isOut && (summary ? summary.isLowStock : currentStock <= product.lowStockLimit);

                  return (
                    <tr key={product.id} className="transition-colors hover:bg-secondary/35">
                      <td className="whitespace-nowrap px-3.5 py-2.5 align-middle text-[11px] text-muted-foreground sm:px-5 sm:py-3.5 sm:text-xs">
                        <DateWithTimeAgo date={product.date} createdAt={product.createdAt} />
                      </td>
                      <td className="px-3 py-2.5 align-middle sm:px-4 sm:py-3.5">
                        <span className="inline-flex rounded-lg bg-secondary px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground sm:py-1 sm:text-xs">
                          {product.code}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-middle sm:px-4 sm:py-3.5">
                        <div className="font-medium text-foreground">{product.name}</div>
                      </td>
                      <td className="px-3 py-2.5 align-middle sm:px-4 sm:py-3.5">
                        <span
                          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium sm:px-2.5 sm:text-xs ${getCategoryPillClass(
                            product.category,
                          )}`}
                        >
                          {product.category}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 align-middle sm:px-3 sm:py-3.5">
                        <span className="text-[11px] text-muted-foreground sm:text-xs">
                          {formatUnitDisplay()}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right align-middle tabular-nums text-muted-foreground sm:px-4 sm:py-3.5">
                        {product.openingStock}
                      </td>
                      <td className="px-3 py-2.5 text-right align-middle tabular-nums sm:px-4 sm:py-3.5">
                        <span
                          className={`font-semibold ${
                            isOut
                              ? 'text-destructive'
                              : isLow
                                ? 'text-peach'
                                : 'text-foreground'
                          }`}
                        >
                          {currentStock}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right align-middle tabular-nums text-muted-foreground sm:px-4 sm:py-3.5">
                        {product.lowStockLimit}
                      </td>
                      <td className="px-3 py-2.5 align-middle sm:px-4 sm:py-3.5">
                        {product.bookingDate || product.bookingStatus ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {product.bookingDate && (
                              <span className="whitespace-nowrap text-[11px] text-muted-foreground sm:text-xs">
                                {formatDate(product.bookingDate)}
                              </span>
                            )}
                            {product.bookingStatus === 'paid' ? (
                              canEdit ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleBookingPaid(product)}
                                  title="Click to mark as Due"
                                  className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-lime-soft px-2 py-0.5 text-[11px] font-semibold text-success transition hover:opacity-80 sm:px-2.5"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Paid
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-lime-soft px-2 py-0.5 text-[11px] font-semibold text-success sm:px-2.5">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Paid
                                </span>
                              )
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-peach-soft px-2 py-0.5 text-[11px] font-semibold text-peach sm:px-2.5">
                                  Due
                                </span>
                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleToggleBookingPaid(product)}
                                    className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-primary/20 bg-primary px-2.5 py-0.5 text-[11px] font-medium text-primary-foreground shadow-2xs transition hover:opacity-90"
                                  >
                                    <Check className="h-3 w-3" />
                                    Mark Paid
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-middle sm:px-4 sm:py-3.5">
                        {isOut ? (
                          <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive sm:px-2.5 sm:py-1 sm:text-xs">
                            <span className="h-1.5 w-1.5 rounded-full bg-destructive" />
                            Out of Stock
                          </span>
                        ) : isLow ? (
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
                      {canEdit && (
                        <td className="px-3.5 py-2.5 text-right align-middle sm:px-5 sm:py-3.5">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditDialog(product)}
                              className="h-8 w-8 rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                              title={`Edit ${product.code}`}
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setDeleteTarget(product)}
                              className="h-8 w-8 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                              title={`Delete ${product.code}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 bg-secondary/20 px-3.5 py-2.5 text-[11px] text-muted-foreground sm:px-5 sm:py-3 sm:text-xs">
          <span>
            Showing <strong className="text-foreground">{filteredProducts.length}</strong> of{' '}
            <strong className="text-foreground">{state.products.length}</strong> products
          </span>
          <span>Stock computed live from Stock In, Stock Out, Returns &amp; Damages</span>
        </div>
      </div>

      {/* Add / Edit Product Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto rounded-3xl border-border bg-card p-4 sm:max-w-2xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold sm:text-xl">
              {editingProduct ? `Edit Product (${editingProduct.code})` : 'Add New Product'}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Add or edit a garment product.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
                {formError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="cn-number">CN Number *</Label>
                <Input
                  id="cn-number"
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="Enter CN number..."
                  className="rounded-xl font-mono uppercase"
                  required={editingProduct !== null || selectedItems.length === 0}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sku-name">Product Name *</Label>
                <div className="relative">
                  <Input
                    id="sku-name"
                    value={form.name}
                    onFocus={() => setNameDropdownOpen(true)}
                    onBlur={() => setTimeout(() => setNameDropdownOpen(false), 150)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setNameDropdownOpen(false);
                    }}
                    onChange={(e) => {
                      setForm((f) => ({ ...f, name: e.target.value }));
                      setNameDropdownOpen(true);
                    }}
                    placeholder="Select or type product name..."
                    autoComplete="off"
                    className={`rounded-xl ${
                      !editingProduct && form.name.trim() ? 'pr-36' : 'pr-9'
                    }`}
                    required={editingProduct !== null || selectedItems.length === 0}
                  />
                  {!editingProduct && form.name.trim() && (
                    <div className="absolute right-8 top-1/2 flex -translate-y-1/2 items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        step="1"
                        aria-label="Product quantity"
                        value={inlineQty}
                        onMouseDown={(e) => e.stopPropagation()}
                        onChange={(e) => setInlineQty(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleQueueCurrentProduct();
                          }
                        }}
                        placeholder="Qty"
                        className="h-6 w-16 rounded-lg border border-input bg-secondary/70 px-1.5 text-center text-xs font-medium tabular-nums text-foreground outline-none focus:border-primary"
                      />
                      <button
                        type="button"
                        aria-label="Add selected product"
                        title="Add product to list"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={handleQueueCurrentProduct}
                        className="grid h-6 w-6 cursor-pointer place-items-center rounded-lg bg-primary text-primary-foreground shadow-xs transition hover:bg-primary/90"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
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
                          form.name.trim().toLowerCase() === option.name.toLowerCase();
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

                {!editingProduct && selectedItems.length > 0 && (
                  <div className="mt-2 space-y-1.5 rounded-2xl border border-border bg-secondary/35 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                      <span>
                        Selected Products ({selectedItems.length})
                      </span>
                      <span className="tabular-nums text-foreground">
                        Total:{' '}
                        {selectedItems
                          .reduce((sum, item) => sum + item.quantity, 0)
                          .toLocaleString('en-IN')}{' '}
                        pcs
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedItems.map((item) => (
                        <div
                          key={item.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs shadow-2xs"
                        >
                          <span className="font-mono text-[11px] font-semibold text-foreground">
                            {item.cnNumber}
                          </span>
                          <span className="font-medium text-foreground">{item.name}</span>
                          <span className="rounded-full bg-lime-soft px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground">
                            {item.quantity} pcs
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${item.cnNumber} ${item.name}`}
                            onClick={() =>
                              setSelectedItems((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            className="ml-0.5 cursor-pointer rounded-full p-0.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="product-date">Date *</Label>
                <Input
                  id="product-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="product-booking-date">Booking Date</Label>
                <Input
                  id="product-booking-date"
                  type="date"
                  value={form.bookingDate}
                  onChange={(e) => setForm((f) => ({ ...f, bookingDate: e.target.value }))}
                  className="rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sku-category">Type *</Label>
                <select
                  id="sku-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as ProductCategory }))
                  }
                  className="flex h-9 w-full rounded-xl border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sku-unit">Unit</Label>
                <Input
                  id="sku-unit"
                  value="Piece (pcs)"
                  readOnly
                  className="rounded-xl bg-secondary/40 text-muted-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sku-opening">Stock *</Label>
                {editingProduct ? (
                  <div className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-input bg-background px-3 shadow-sm focus-within:ring-1 focus-within:ring-ring">
                    <input
                      id="sku-opening"
                      type="number"
                      min={0}
                      step="1"
                      value={form.openingStock}
                      onChange={(e) => setForm((f) => ({ ...f, openingStock: e.target.value }))}
                      className="w-full min-w-[48px] bg-transparent text-sm tabular-nums outline-none"
                      required
                    />
                    <span className="shrink-0 rounded-full bg-lime-soft px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                      {form.name.trim()
                        ? `${form.name.trim()} (${form.category}): ${selectedProductStock.productTotal.toLocaleString('en-IN')} pcs`
                        : `${form.category}: ${selectedProductStock.categoryTotal.toLocaleString('en-IN')} pcs`}
                    </span>
                  </div>
                ) : (
                  <div
                    id="sku-opening"
                    className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-input bg-secondary/40 px-3 shadow-sm"
                  >
                    <span className="rounded-full bg-lime-soft px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                      {form.name.trim()
                        ? `${form.name.trim()} (${form.category}): ${selectedProductStock.productTotal.toLocaleString('en-IN')} pcs`
                        : `${form.category}: ${selectedProductStock.categoryTotal.toLocaleString('en-IN')} pcs`}
                    </span>
                    {selectedItems.length > 0 && (
                      <span className="text-xs font-semibold tabular-nums text-foreground">
                        +{selectedItems
                          .reduce((sum, item) => sum + item.quantity, 0)
                          .toLocaleString('en-IN')}{' '}
                        pcs
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sku-low-limit">Low Stock Alert Limit *</Label>
                <Input
                  id="sku-low-limit"
                  type="number"
                  min={0}
                  step="1"
                  value={form.lowStockLimit}
                  onChange={(e) => setForm((f) => ({ ...f, lowStockLimit: e.target.value }))}
                  className="rounded-xl tabular-nums"
                  required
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
                {editingProduct
                  ? 'Save Changes'
                  : selectedItems.length > 0
                    ? `Create ${selectedItems.length + (form.name.trim() ? 1 : 0)} Product${
                        selectedItems.length + (form.name.trim() ? 1 : 0) > 1 ? 's' : ''
                      }`
                    : 'Create Product'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto rounded-3xl border-border bg-card p-4 sm:max-w-md sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold sm:text-lg">
              Delete Product?
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm">
              Are you sure you want to remove{' '}
              <strong className="text-foreground">
                {deleteTarget?.code} — {deleteTarget?.name}
              </strong>
              ? This action removes the product from the catalog.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="rounded-full"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={confirmDelete}
              className="rounded-full"
            >
              Delete Product
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
