import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  Calendar,
  Check,
  ChevronDown,
  Download,
  PackageCheck,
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
import type {
  Product,
  ProductCategory,
  ProductStockSummary,
  ReturnEntry,
} from '@/types/erp';
import { DateWithTimeAgo } from '@/components/ui/added-time';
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
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const REASON_CHIPS: string[] = [
  'Wrong item sent',
  'Stitching defect',
  'Damaged in transit',
  'Quality issue',
  'Order return',
];

function isExchangeReturn(ret: ReturnEntry): boolean {
  return ret.reason.startsWith('[Exchange');
}

function findProductStockInfo(
  products: Product[],
  stockByProductId: Record<string, ProductStockSummary>,
  name: string,
  category: ProductCategory,
) {
  const nameKey = name.trim().toLowerCase();
  let productTotal = 0;
  let categoryTotal = 0;
  let bestSameCategory: Product | undefined;
  let bestSameCategoryStock = -Infinity;
  let bestAnyCategory: Product | undefined;
  let bestAnyCategoryStock = -Infinity;

  for (const p of products) {
    const qty = stockByProductId[p.id]?.currentStock ?? p.openingStock;
    if (p.category === category) {
      categoryTotal += qty;
    }
    if (nameKey && p.name.toLowerCase() === nameKey) {
      productTotal += qty;
      if (qty > bestAnyCategoryStock) {
        bestAnyCategoryStock = qty;
        bestAnyCategory = p;
      }
      if (p.category === category && qty > bestSameCategoryStock) {
        bestSameCategoryStock = qty;
        bestSameCategory = p;
      }
    }
  }

  return {
    productTotal,
    categoryTotal,
    bestProduct: bestSameCategory ?? bestAnyCategory,
  };
}

function generateUniqueProductCode(
  products: Product[],
  preferredBase: string,
  productName: string,
  extraUsedCodes?: Set<string>,
): string {
  const existing = new Set(products.map((p) => p.code.toUpperCase()));
  if (extraUsedCodes) {
    for (const c of extraUsedCodes) existing.add(c.toUpperCase());
  }

  const cleanedBase = preferredBase.trim().toUpperCase();
  if (cleanedBase && !existing.has(cleanedBase)) {
    return cleanedBase;
  }

  const preset = ALL_GARMENT_OPTIONS.find(
    (opt) => opt.name.toLowerCase() === productName.trim().toLowerCase(),
  );
  const prefix = preset?.codePrefix ?? 'CN';
  let seq = products.length + 1;
  let candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
  while (existing.has(candidate)) {
    seq += 1;
    candidate = `${prefix}-${String(seq).padStart(3, '0')}`;
  }
  return candidate;
}

function GarmentNameCombobox({
  id,
  value,
  onChange,
  onSelectOption,
  inlineQty,
  onInlineQtyChange,
  onQueueCurrent,
  placeholder = 'Select or type product name...',
  required = true,
}: {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  onSelectOption: (option: GarmentOption) => void;
  inlineQty: string;
  onInlineQtyChange: (nextQty: string) => void;
  onQueueCurrent: () => void;
  placeholder?: string;
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const filteredOptions = useMemo(() => {
    const q = value.trim().toLowerCase();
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
  }, [value]);

  return (
    <div className="relative">
      <Input
        id={id}
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        autoComplete="off"
        className={`rounded-xl ${value.trim() ? 'pr-36' : 'pr-9'}`}
        required={required}
      />
      {value.trim() && (
        <div className="absolute right-8 top-1/2 flex -translate-y-1/2 items-center gap-1">
          <input
            type="number"
            min={1}
            step="1"
            aria-label="Product quantity"
            value={inlineQty}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => onInlineQtyChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onQueueCurrent();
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
            onClick={onQueueCurrent}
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
        onClick={() => setOpen((prev) => !prev)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-muted-foreground hover:text-foreground"
      >
        <ChevronDown
          className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg">
          {filteredOptions.map((option) => {
            const selected = value.trim().toLowerCase() === option.name.toLowerCase();
            return (
              <button
                key={option.name}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onSelectOption(option);
                  setOpen(false);
                }}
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
  );
}

export function ReturnsPage() {
  const {
    state,
    stockByProductId,
    addProduct,
    addReturn,
    deleteReturn,
  } = useErp();
  const canEdit = canMutate(state.currentRole, 'returns');

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  // Dialog form state
  const [orderRef, setOrderRef] = useState('');
  const [refDropdownOpen, setRefDropdownOpen] = useState(false);
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState<ProductCategory>('T-Shirt');
  const [date, setDate] = useState(todayISO());
  const [inlineQty, setInlineQty] = useState('1');
  const [selectedItems, setSelectedItems] = useState<
    Array<{
      id: string;
      orderNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }>
  >([]);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (dialogOpen) {
      setOrderRef('');
      setRefDropdownOpen(false);
      setProductName('');
      setProductCategory('T-Shirt');
      setDate(todayISO());
      setInlineQty('1');
      setSelectedItems([]);
      setReason('');
    }
  }, [dialogOpen]);

  const productById = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of state.products) map[p.id] = p;
    return map;
  }, [state.products]);

  const recentRefOptions = useMemo(() => {
    return [...state.sales]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12)
      .map((s) => {
        const prod = productById[s.productId];
        return {
          key: s.id,
          ref: s.invoiceNo,
          date: s.date,
          quantity: s.quantity,
          productName: prod?.name ?? '',
          category: prod?.category ?? ('T-Shirt' as ProductCategory),
          code: prod?.code ?? '',
        };
      });
  }, [state.sales, productById]);

  const filteredRefOptions = useMemo(() => {
    const q = orderRef.trim().toLowerCase();
    if (!q) return recentRefOptions;
    const isExact = recentRefOptions.some((opt) => opt.ref.toLowerCase() === q);
    if (isExact) return recentRefOptions;
    const matches = recentRefOptions.filter(
      (opt) =>
        opt.ref.toLowerCase().includes(q) ||
        opt.productName.toLowerCase().includes(q) ||
        opt.code.toLowerCase().includes(q),
    );
    return matches.length > 0 ? matches : recentRefOptions;
  }, [orderRef, recentRefOptions]);

  const returnedStockInfo = useMemo(
    () =>
      findProductStockInfo(state.products, stockByProductId, productName, productCategory),
    [state.products, stockByProductId, productName, productCategory],
  );

  const queuedTotalQty = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedItems],
  );
  const totalReturnCount = selectedItems.length + (productName.trim() ? 1 : 0);

  const handleQueueCurrentProduct = () => {
    const stampedOrder = orderRef.trim().toUpperCase();
    if (!stampedOrder) {
      toast.error('Please enter an Order Number before selecting a product.');
      document.getElementById('ret-order-ref')?.focus();
      return;
    }
    const trimmedName = productName.trim();
    if (!trimmedName) {
      toast.error('Please select or type a product name before ticking.');
      return;
    }
    const parsedQty = Math.floor(Number(inlineQty));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      toast.error('Quantity must be greater than 0.');
      return;
    }
    const itemKey = `${stampedOrder}::${trimmedName.toLowerCase()}`;
    setSelectedItems((prev) => {
      const existingIndex = prev.findIndex(
        (item) =>
          item.orderNumber === stampedOrder &&
          item.name.toLowerCase() === trimmedName.toLowerCase(),
      );
      if (existingIndex >= 0) {
        return prev.map((item, idx) =>
          idx === existingIndex
            ? {
                ...item,
                quantity: item.quantity + parsedQty,
                category: productCategory,
              }
            : item,
        );
      }
      return [
        ...prev,
        {
          id: itemKey,
          orderNumber: stampedOrder,
          name: trimmedName,
          category: productCategory,
          quantity: parsedQty,
        },
      ];
    });
    setProductName('');
    setInlineQty('1');
  };

  const customerReturns = useMemo(
    () =>
      state.returns.filter(
        (r) => r.type === 'sales_return' && !isExchangeReturn(r),
      ),
    [state.returns],
  );

  const dailyReturnTotals = useMemo(() => {
    const byDate = new Map<string, { date: string; customerUnits: number }>();
    for (const r of customerReturns) {
      const existing = byDate.get(r.date) ?? {
        date: r.date,
        customerUnits: 0,
      };
      existing.customerUnits += r.quantity;
      byDate.set(r.date, existing);
    }
    return Array.from(byDate.values())
      .map((item) => ({
        ...item,
        netReturned: item.customerUnits,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [customerReturns]);

  const filteredReturns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...customerReturns]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((r) => {
        if (dateFilter && r.date !== dateFilter) return false;
        if (!q) return true;
        const prod = productById[r.productId];
        return (
          r.originalRef.toLowerCase().includes(q) ||
          r.reason.toLowerCase().includes(q) ||
          (prod?.name.toLowerCase().includes(q) ?? false) ||
          (prod?.code.toLowerCase().includes(q) ?? false)
        );
      });
  }, [customerReturns, search, dateFilter, productById]);

  const filteredNetQty = useMemo(
    () => filteredReturns.reduce((sum, r) => sum + r.quantity, 0),
    [filteredReturns],
  );

  const kpis = useMemo(() => {
    let customerRetQty = 0;
    for (const r of filteredReturns) {
      customerRetQty += r.quantity;
    }
    return {
      customerRetQty,
      recordCount: filteredReturns.length,
    };
  }, [filteredReturns]);

  const handlePickRecentRef = (opt: (typeof recentRefOptions)[number]) => {
    setOrderRef(opt.ref);
    if (opt.productName) {
      setProductName(opt.productName);
      setProductCategory(opt.category);
    }
    setRefDropdownOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedRef = orderRef.trim().toUpperCase();
    const trimmedName = productName.trim();
    const trimmedReason = reason.trim();
    const resolvedDate = date || todayISO();

    if (selectedItems.length === 0 && !trimmedRef) {
      toast.error('Please enter an Order Number before selecting a product.');
      document.getElementById('ret-order-ref')?.focus();
      return;
    }

    const batch: Array<{
      orderNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }> = [
      ...selectedItems.map((item) => ({
        orderNumber: item.orderNumber,
        name: item.name,
        category: item.category,
        quantity: item.quantity,
      })),
    ];

    if (trimmedName) {
      if (!trimmedRef) {
        toast.error('Please enter an Order Number before selecting a product.');
        document.getElementById('ret-order-ref')?.focus();
        return;
      }
      const activeQty = Math.floor(Number(inlineQty) || 0);
      if (activeQty <= 0) {
        toast.error('Quantity must be greater than 0.');
        return;
      }
      const existingIdx = batch.findIndex(
        (item) =>
          item.orderNumber === trimmedRef &&
          item.name.toLowerCase() === trimmedName.toLowerCase(),
      );
      const existingItem = existingIdx >= 0 ? batch[existingIdx] : undefined;
      if (existingItem) {
        batch[existingIdx] = {
          ...existingItem,
          quantity: existingItem.quantity + activeQty,
        };
      } else {
        batch.push({
          orderNumber: trimmedRef,
          name: trimmedName,
          category: productCategory,
          quantity: activeQty,
        });
      }
    }

    if (batch.length === 0) {
      toast.error('Please select or enter at least one Product Name.');
      return;
    }
    if (!trimmedReason) {
      toast.error('Please enter or select a reason.');
      return;
    }

    const extraProducts: Product[] = [];
    const extraUsedCodes = new Set<string>();

    for (const item of batch) {
      const allProducts = [...state.products, ...extraProducts];
      const info = findProductStockInfo(
        allProducts,
        stockByProductId,
        item.name,
        item.category,
      );
      let resolvedProductId = info.bestProduct?.id;
      if (!resolvedProductId) {
        const code = generateUniqueProductCode(
          allProducts,
          item.orderNumber,
          item.name,
          extraUsedCodes,
        );
        extraUsedCodes.add(code);
        const createdProd = addProduct({
          date: resolvedDate,
          code,
          name: item.name,
          category: item.category,
          unit: 'piece',
          openingStock: 0,
          lowStockLimit: 15,
        });
        extraProducts.push(createdProd);
        resolvedProductId = createdProd.id;
      }

      addReturn({
        date: resolvedDate,
        type: 'sales_return',
        originalRef: item.orderNumber,
        productId: resolvedProductId,
        quantity: item.quantity,
        reason: trimmedReason,
      });
    }

    const totalAdded = batch.reduce((sum, item) => sum + item.quantity, 0);
    if (batch.length === 1) {
      toast.success(`Return recorded (+${totalAdded} pcs added back to stock)`);
    } else {
      toast.success(
        `Recorded ${batch.length} returns (+${totalAdded.toLocaleString('en-IN')} pcs added back to stock)`,
      );
    }
    setDialogOpen(false);
  };

  const handleDelete = (ret: ReturnEntry) => {
    deleteReturn(ret.id);
    toast.success(`Deleted return entry (${ret.originalRef})`);
  };

  const exportReturnsList = (
    items: ReturnEntry[],
    opts: { filename: string; title: string; subtitle: string },
  ) => {
    let custQty = 0;
    for (const r of items) {
      custQty += r.quantity;
    }
    const rows: (string | number)[][] = items.map((r) => {
      const prod = productById[r.productId];
      return [
        formatDate(r.date),
        'Stock Return',
        r.originalRef,
        prod ? `${prod.code} - ${prod.name}` : r.productId,
        `+${r.quantity} pcs`,
        r.reason,
      ];
    });
    if (items.length > 0) {
      rows.push([
        'TOTAL',
        `${items.length} record(s)`,
        '',
        '',
        `+${custQty} pcs`,
        `Total Returns +${custQty} pcs`,
      ]);
    }

    exportToPDF({
      filename: opts.filename,
      title: opts.title,
      subtitle: opts.subtitle,
      headers: ['Date', 'Type', 'Order Number', 'Product (CN Number)', 'Qty', 'Reason'],
      rows,
      company: state.company,
      summary: [
        { label: 'Returns (+)', value: `+${custQty} pcs`, tone: 'success' },
        { label: 'Total Records', value: `${items.length}` },
      ],
      orientation: 'landscape',
    });
  };

  const handleExportPDF = () => {
    const scopeParts: string[] = [`${filteredReturns.length} record(s)`];
    if (dateFilter) scopeParts.push(`Date: ${formatDate(dateFilter)}`);
    exportReturnsList(filteredReturns, {
      filename: `returns-${dateFilter || todayISO()}`,
      title: dateFilter
        ? `Returns — ${formatDate(dateFilter)}`
        : 'Returns Register',
      subtitle: `${scopeParts.join(' • ')} • Pure unit quantities`,
    });
    toast.success(`Opened Returns PDF (${filteredReturns.length} entries)`);
  };

  const handleExportDayPDF = (dayDate: string) => {
    const dayItems = customerReturns.filter((r) => r.date === dayDate);
    exportReturnsList(dayItems, {
      filename: `returns-${dayDate}`,
      title: `Daily Returns Report — ${formatDate(dayDate)}`,
      subtitle: `${dayItems.length} record(s) on ${formatDate(dayDate)} • Pure unit quantities`,
    });
    toast.success(`Opened Returns PDF for ${formatDate(dayDate)}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight">
            Returns
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Track returned garment orders (+stock added back to inventory).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="date"
                aria-label="Filter returns by date"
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
              Record Return
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Returned Stock (+Stock)
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate text-success">
            +{kpis.customerRetQty} pcs
          </p>
        </div>

        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Return Records
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <PackageCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate text-foreground">
            {kpis.recordCount} {kpis.recordCount === 1 ? 'record' : 'records'}
          </p>
        </div>
      </div>

      {/* Daily Returns Totals */}
      {dailyReturnTotals.length > 0 && (
        <div className="card-surface p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-xs sm:text-sm font-semibold">
                Daily Returns Totals
              </h2>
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
                  <TableHead className="text-right">Returned (+)</TableHead>
                  <TableHead className="text-right">Net Stock Returned</TableHead>
                  <TableHead className="text-right">Export</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyReturnTotals.map((day) => {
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
                      <TableCell className="text-right whitespace-nowrap tabular-nums text-xs sm:text-sm text-success font-medium">
                        {day.customerUnits > 0 ? `+${day.customerUnits} pcs` : '—'}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums font-semibold text-xs sm:text-sm text-success">
                        +{day.netReturned} pcs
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

      {/* Table Card */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-xs sm:text-sm font-semibold text-foreground">
            Returns ({filteredReturns.length})
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-[220px] sm:flex-initial">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, CN number, or reason..."
                className="pl-9 rounded-xl text-xs sm:text-sm"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto -mx-4 px-4 sm:-mx-5 sm:px-5">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Order Number</TableHead>
                <TableHead>Product (CN Number)</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead>Reason</TableHead>
                {canEdit && <TableHead className="text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredReturns.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canEdit ? 7 : 6}
                    className="text-center py-10 text-muted-foreground"
                  >
                    No return records found.
                  </TableCell>
                </TableRow>
              ) : (
                filteredReturns.map((ret) => {
                  const product = productById[ret.productId];
                  return (
                    <TableRow key={ret.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        <DateWithTimeAgo date={ret.date} createdAt={ret.createdAt} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-lime-soft text-success">
                          <ArrowDownLeft className="h-3 w-3" />
                          Stock Return
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-semibold text-xs font-mono">
                        {ret.originalRef}
                      </TableCell>
                      <TableCell className="min-w-[180px]">
                        <div className="font-medium text-sm">
                          {product?.name ?? ret.productId}
                        </div>
                        {product && (
                          <div className="text-xs text-muted-foreground">
                            {product.code} • {product.category}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums font-semibold">
                        <span className="text-success">+{ret.quantity} pcs</span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground max-w-[260px]">
                        {ret.reason}
                      </TableCell>
                      {canEdit && (
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                            title="Delete Return"
                            onClick={() => handleDelete(ret)}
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
            {filteredReturns.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="font-semibold text-xs sm:text-sm">
                    Total Returns ({filteredReturns.length} record
                    {filteredReturns.length === 1 ? '' : 's'})
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap tabular-nums font-bold">
                    <span className="text-success">+{filteredNetQty} pcs</span>
                  </TableCell>
                  <TableCell colSpan={canEdit ? 2 : 1} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </div>

      {/* Record Return Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto rounded-3xl border-border bg-card p-4 sm:max-w-2xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold sm:text-xl">
              Record Return
            </DialogTitle>
            <DialogDescription className="sr-only">
              Record a stock return and add units back to inventory.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Row 1: Order Number + Searchable Product Name */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ret-order-ref">Order Number *</Label>
                <div className="relative">
                  <Input
                    id="ret-order-ref"
                    value={orderRef}
                    onFocus={() => {
                      if (recentRefOptions.length > 0) setRefDropdownOpen(true);
                    }}
                    onBlur={() => setTimeout(() => setRefDropdownOpen(false), 150)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') setRefDropdownOpen(false);
                    }}
                    onChange={(e) => {
                      setOrderRef(e.target.value);
                      if (recentRefOptions.length > 0) setRefDropdownOpen(true);
                    }}
                    placeholder="e.g., OUT-2026-001"
                    autoComplete="off"
                    className={`rounded-xl font-mono uppercase ${
                      recentRefOptions.length > 0 ? 'pr-9' : ''
                    }`}
                    required={selectedItems.length === 0}
                  />
                  {recentRefOptions.length > 0 && (
                    <button
                      type="button"
                      aria-label="Pick recent reference"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setRefDropdownOpen((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-muted-foreground hover:text-foreground"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          refDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  )}

                  {refDropdownOpen && filteredRefOptions.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg sm:min-w-[260px]">
                      <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Recent Stock Out Refs
                      </div>
                      {filteredRefOptions.map((opt) => {
                        const selected =
                          orderRef.trim().toLowerCase() === opt.ref.toLowerCase();
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => handlePickRecentRef(opt)}
                            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                              selected
                                ? 'bg-primary text-primary-foreground'
                                : 'text-foreground hover:bg-secondary'
                            }`}
                          >
                            <span className="min-w-0 truncate">
                              <span className="font-mono font-semibold">{opt.ref}</span>
                              {opt.productName && (
                                <span
                                  className={`ml-1.5 ${
                                    selected
                                      ? 'text-primary-foreground/80'
                                      : 'text-muted-foreground'
                                  }`}
                                >
                                  • {opt.productName}
                                </span>
                              )}
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums ${
                                selected
                                  ? 'bg-primary-foreground/20 text-primary-foreground'
                                  : 'bg-secondary text-muted-foreground'
                              }`}
                            >
                              {opt.quantity} pcs
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ret-product-name">Product Name *</Label>
                <GarmentNameCombobox
                  id="ret-product-name"
                  value={productName}
                  onChange={setProductName}
                  onSelectOption={(option) => {
                    if (!orderRef.trim()) {
                      toast.error('Please enter an Order Number before selecting a product.');
                      document.getElementById('ret-order-ref')?.focus();
                      return;
                    }
                    setProductName(option.name);
                    setProductCategory(option.category);
                  }}
                  inlineQty={inlineQty}
                  onInlineQtyChange={setInlineQty}
                  onQueueCurrent={handleQueueCurrentProduct}
                  required={selectedItems.length === 0}
                />

                {selectedItems.length > 0 && (
                  <div className="mt-2 space-y-1.5 rounded-2xl border border-border bg-secondary/35 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                      <span>Selected Products ({selectedItems.length})</span>
                      <span className="tabular-nums text-foreground">
                        Total: {queuedTotalQty.toLocaleString('en-IN')} pcs
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedItems.map((item) => (
                        <div
                          key={`${item.orderNumber}::${item.name.toLowerCase()}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs shadow-2xs"
                        >
                          <span className="font-mono text-[11px] font-semibold text-foreground">
                            {item.orderNumber}
                          </span>
                          <span className="font-medium text-foreground">{item.name}</span>
                          <span className="rounded-full bg-lime-soft px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground">
                            +{item.quantity} pcs
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${item.orderNumber} ${item.name}`}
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

            {/* Row 2: Date + Type + Unit */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ret-date">Date *</Label>
                <Input
                  id="ret-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ret-type">Type *</Label>
                <select
                  id="ret-type"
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
                <Label htmlFor="ret-unit">Unit</Label>
                <Input
                  id="ret-unit"
                  value="Piece (pcs)"
                  readOnly
                  className="rounded-xl bg-secondary/40 text-muted-foreground"
                />
              </div>
            </div>

            {/* Row 3: Quantity (with live stock badge) + Reason */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ret-qty">Quantity *</Label>
                <div
                  id="ret-qty"
                  className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-input bg-secondary/40 px-3 shadow-sm"
                >
                  <span className="rounded-full bg-lime-soft px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                    {productName.trim()
                      ? `${productName.trim()} (${productCategory}): ${returnedStockInfo.productTotal.toLocaleString('en-IN')} pcs`
                      : `${productCategory}: ${returnedStockInfo.categoryTotal.toLocaleString('en-IN')} pcs`}
                  </span>
                  {selectedItems.length > 0 && (
                    <span className="text-xs font-semibold tabular-nums text-foreground">
                      +{queuedTotalQty.toLocaleString('en-IN')} pcs
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ret-reason">Reason *</Label>
                <Input
                  id="ret-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Type or pick a reason below..."
                  className="rounded-xl"
                  required
                />
              </div>
            </div>

            {/* Quick Clickable Reason Chips */}
            <div className="flex flex-wrap gap-1.5">
              {REASON_CHIPS.map((chip) => {
                const active = reason.trim().toLowerCase() === chip.toLowerCase();
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setReason(chip)}
                    className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-secondary text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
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
                {selectedItems.length > 0
                  ? `Save ${totalReturnCount} Return${totalReturnCount > 1 ? 's' : ''}`
                  : 'Save Return'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
