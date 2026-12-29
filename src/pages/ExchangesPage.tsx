import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  Download,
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
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { exportToPDF, formatDate, todayISO } from '@/lib/format';
import {
  ALL_GARMENT_OPTIONS,
  PRODUCT_CATEGORIES,
  type GarmentOption,
} from '@/lib/garment-presets';
import { canMutate } from '@/lib/rbac';
import { useErp } from '@/store/erp-store';
import {
  COURIER_PRESETS,
  type Product,
  type ProductCategory,
  type ReturnEntry,
} from '@/types/erp';

const EXCHANGE_REASON_CHIPS = [
  'Item exchange requested',
  'Defective piece replacement',
  'Wrong item sent',
  'Quality issue',
  'Style swap',
];

function isExchangeEntry(entry: ReturnEntry): boolean {
  return entry.type === 'sales_return' && entry.reason.startsWith('[Exchange');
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
  onChange: (next: string) => void;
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
        aria-label="Toggle product name options"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-muted-foreground hover:text-foreground"
      >
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg">
          {filteredOptions.length === 0 ? (
            <div className="px-3 py-2 text-xs text-muted-foreground">
              No preset match — custom product &ldquo;{value.trim()}&rdquo; will be used.
            </div>
          ) : (
            filteredOptions.map((option) => {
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
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                    selected
                      ? 'bg-primary text-primary-foreground'
                      : 'text-foreground hover:bg-secondary'
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    {selected && <Check className="h-3.5 w-3.5" />}
                    {option.name}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      selected
                        ? 'bg-primary-foreground/20 text-primary-foreground'
                        : 'bg-secondary text-muted-foreground'
                    }`}
                  >
                    {option.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export function ExchangesPage() {
  const { state, stockByProductId, addProduct, addReturn, addSale, deleteReturn, deleteSale } = useErp();
  const canEdit = canMutate(state.currentRole, 'exchanges');

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  // Modal fields matching the exact Exchange modal layout
  const [orderRef, setOrderRef] = useState('');
  const [refDropdownOpen, setRefDropdownOpen] = useState(false);
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState<ProductCategory>('T-Shirt');
  const [date, setDate] = useState(todayISO());
  const [inlineRetQty, setInlineRetQty] = useState('1');
  const [selectedReturnedItems, setSelectedReturnedItems] = useState<
    Array<{
      id: string;
      orderNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }>
  >([]);
  const [reason, setReason] = useState('');

  // Replacement product fields
  const [replaceProductName, setReplaceProductName] = useState('');
  const [replaceCategory, setReplaceCategory] = useState<ProductCategory>('T-Shirt');
  const [inlineRepQty, setInlineRepQty] = useState('1');
  const [selectedReplacementItems, setSelectedReplacementItems] = useState<
    Array<{
      id: string;
      orderNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }>
  >([]);
  const [replaceCourier, setReplaceCourier] = useState<string>(COURIER_PRESETS[0]);

  const productsById = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of state.products) {
      map[p.id] = p;
    }
    return map;
  }, [state.products]);

  const recentRefOptions = useMemo(() => {
    return [...state.sales]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 12)
      .map((s) => {
        const prod = productsById[s.productId];
        return {
          key: s.id,
          ref: s.invoiceNo,
          productId: s.productId,
          productName: prod?.name ?? '',
          category: prod?.category ?? ('T-Shirt' as ProductCategory),
          quantity: s.quantity,
        };
      });
  }, [state.sales, productsById]);

  const filteredRefOptions = useMemo(() => {
    const q = orderRef.trim().toLowerCase();
    if (!q) return recentRefOptions;
    return recentRefOptions.filter(
      (o) =>
        o.ref.toLowerCase().includes(q) || o.productName.toLowerCase().includes(q),
    );
  }, [recentRefOptions, orderRef]);

  const getStockStats = (name: string, cat: ProductCategory) => {
    const trimmed = name.trim().toLowerCase();
    let productTotal = 0;
    let categoryTotal = 0;
    for (const p of state.products) {
      const qty = stockByProductId[p.id]?.currentStock ?? p.openingStock;
      if (p.category === cat) categoryTotal += qty;
      if (trimmed && p.name.trim().toLowerCase() === trimmed) {
        productTotal += qty;
      }
    }
    return { productTotal, categoryTotal };
  };

  const returnedStockInfo = getStockStats(productName, productCategory);
  const replaceStockInfo = getStockStats(replaceProductName, replaceCategory);
  const queuedReturnedTotalQty = useMemo(
    () => selectedReturnedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedReturnedItems],
  );
  const queuedReplacementTotalQty = useMemo(
    () => selectedReplacementItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedReplacementItems],
  );
  const activeReplaceQtyNum = Math.max(0, Math.floor(Number(inlineRepQty) || 0));
  const totalReplaceDispatchQty =
    queuedReplacementTotalQty + (replaceProductName.trim() !== '' ? activeReplaceQtyNum : 0);

  const exceedsExchangeStockInfo = useMemo(() => {
    const demandByName = new Map<string, { name: string; category: ProductCategory; qty: number }>();
    for (const item of selectedReplacementItems) {
      const key = item.name.trim().toLowerCase();
      const prev = demandByName.get(key);
      if (prev) {
        prev.qty += item.quantity;
      } else {
        demandByName.set(key, { name: item.name, category: item.category, qty: item.quantity });
      }
    }
    if (replaceProductName.trim() !== '') {
      const key = replaceProductName.trim().toLowerCase();
      const prev = demandByName.get(key);
      if (prev) {
        prev.qty += activeReplaceQtyNum;
      } else {
        demandByName.set(key, {
          name: replaceProductName.trim(),
          category: replaceCategory,
          qty: activeReplaceQtyNum,
        });
      }
    }
    for (const entry of demandByName.values()) {
      const available = getStockStats(entry.name, entry.category).productTotal;
      if (entry.qty > available) {
        return { exceeds: true, name: entry.name, requested: entry.qty, available };
      }
    }
    return { exceeds: false, name: '', requested: 0, available: 0 };
  }, [
    selectedReplacementItems,
    replaceProductName,
    replaceCategory,
    activeReplaceQtyNum,
    state.products,
    stockByProductId,
  ]);

  const exchangeEntries = useMemo(
    () => state.returns.filter(isExchangeEntry).sort((a, b) => b.date.localeCompare(a.date)),
    [state.returns],
  );

  const filteredExchanges = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exchangeEntries.filter((ex) => {
      if (dateFilter && ex.date !== dateFilter) return false;
      if (!q) return true;
      const prod = productsById[ex.productId];
      return (
        ex.originalRef.toLowerCase().includes(q) ||
        ex.reason.toLowerCase().includes(q) ||
        (prod?.name.toLowerCase().includes(q) ?? false) ||
        (prod?.code.toLowerCase().includes(q) ?? false)
      );
    });
  }, [exchangeEntries, search, dateFilter, productsById]);

  const kpis = useMemo(() => {
    let totalReturnedIn = 0;
    const productSet = new Set<string>();
    let latestDate: string | null = null;
    for (const ex of filteredExchanges) {
      totalReturnedIn += ex.quantity;
      productSet.add(ex.productId);
      if (!latestDate || ex.date > latestDate) latestDate = ex.date;
    }
    return {
      totalOrders: filteredExchanges.length,
      totalReturnedIn,
      uniqueProducts: productSet.size,
      latestDate,
    };
  }, [filteredExchanges]);

  const dailyExchangeTotals = useMemo(() => {
    const map = new Map<string, { date: string; orders: number; unitsIn: number }>();
    for (const ex of exchangeEntries) {
      const cur = map.get(ex.date) ?? { date: ex.date, orders: 0, unitsIn: 0 };
      cur.orders += 1;
      cur.unitsIn += ex.quantity;
      map.set(ex.date, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [exchangeEntries]);

  const openModal = () => {
    setOrderRef('');
    setRefDropdownOpen(false);
    setProductName('');
    setProductCategory('T-Shirt');
    setDate(todayISO());
    setInlineRetQty('1');
    setSelectedReturnedItems([]);
    setReason('');
    setReplaceProductName('');
    setReplaceCategory('T-Shirt');
    setInlineRepQty('1');
    setSelectedReplacementItems([]);
    setReplaceCourier(COURIER_PRESETS[0]);
    setDialogOpen(true);
  };

  const handleQueueReturnedProduct = () => {
    const stampedOrder = orderRef.trim().toUpperCase();
    if (!stampedOrder) {
      toast.error('Please enter an Order Number before selecting a product.');
      document.getElementById('exc-order-ref')?.focus();
      return;
    }
    const trimmedName = productName.trim();
    if (!trimmedName) {
      toast.error('Please select or type a returned product name before ticking.');
      return;
    }
    const parsedQty = Math.floor(Number(inlineRetQty));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      toast.error('Returned Qty must be greater than 0.');
      return;
    }
    const itemKey = `${stampedOrder}::${trimmedName.toLowerCase()}`;
    setSelectedReturnedItems((prev) => {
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
    setInlineRetQty('1');
  };

  const handleQueueReplacementProduct = () => {
    const stampedOrder = orderRef.trim().toUpperCase();
    if (!stampedOrder) {
      toast.error('Please enter an Order Number before selecting a product.');
      document.getElementById('exc-order-ref')?.focus();
      return;
    }
    const trimmedName = replaceProductName.trim();
    if (!trimmedName) {
      toast.error('Please select or type a replacement product name before ticking.');
      return;
    }
    const parsedQty = Math.floor(Number(inlineRepQty));
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      toast.error('Replacement Qty must be greater than 0.');
      return;
    }
    const itemKey = `${stampedOrder}::${trimmedName.toLowerCase()}`;
    setSelectedReplacementItems((prev) => {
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
                category: replaceCategory,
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
          category: replaceCategory,
          quantity: parsedQty,
        },
      ];
    });
    setReplaceProductName('');
    setInlineRepQty('1');
  };

  const handlePickRecentRef = (opt: (typeof recentRefOptions)[number]) => {
    setOrderRef(opt.ref);
    if (opt.productName) {
      setProductName(opt.productName);
      setProductCategory(opt.category);
    }
    setRefDropdownOpen(false);
  };

  const resolveOrCreateProduct = (
    name: string,
    cat: ProductCategory,
    entryDate: string,
    usedCodes: Set<string>,
    extraProducts: Product[],
  ) => {
    const trimmed = name.trim();
    const pool = [...state.products, ...extraProducts];
    const existing = pool.find(
      (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase() && p.category === cat,
    ) ?? pool.find((p) => p.name.trim().toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;

    const prefix = trimmed
      .split(/\s+/)
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'PR';

    let seq = pool.length + 1;
    let code = `${prefix}-${String(seq).padStart(3, '0')}`;
    while (usedCodes.has(code.toUpperCase())) {
      seq += 1;
      code = `${prefix}-${String(seq).padStart(3, '0')}`;
    }
    usedCodes.add(code.toUpperCase());

    const created = addProduct({
      date: entryDate,
      code,
      name: trimmed,
      category: cat,
      unit: 'piece',
      lowStockLimit: 20,
      openingStock: 0,
    });
    extraProducts.push(created);
    return created;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedRef = orderRef.trim().toUpperCase();
    const retName = productName.trim();
    const repName = replaceProductName.trim();
    const trimmedReason = reason.trim();

    if (
      selectedReturnedItems.length === 0 &&
      selectedReplacementItems.length === 0 &&
      !trimmedRef
    ) {
      toast.error('Please enter an Order Number before selecting a product.');
      document.getElementById('exc-order-ref')?.focus();
      return;
    }

    const returnedBatch: Array<{
      orderNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }> = [
      ...selectedReturnedItems.map((item) => ({
        orderNumber: item.orderNumber,
        name: item.name,
        category: item.category,
        quantity: item.quantity,
      })),
    ];
    if (retName) {
      if (!trimmedRef) {
        toast.error('Please enter an Order Number before selecting a product.');
        document.getElementById('exc-order-ref')?.focus();
        return;
      }
      const retQty = Math.floor(Number(inlineRetQty) || 0);
      if (retQty <= 0) {
        toast.error('Returned Qty must be greater than 0.');
        return;
      }
      const existingIdx = returnedBatch.findIndex(
        (item) =>
          item.orderNumber === trimmedRef &&
          item.name.toLowerCase() === retName.toLowerCase(),
      );
      const existingItem = existingIdx >= 0 ? returnedBatch[existingIdx] : undefined;
      if (existingItem) {
        returnedBatch[existingIdx] = {
          ...existingItem,
          quantity: existingItem.quantity + retQty,
        };
      } else {
        returnedBatch.push({
          orderNumber: trimmedRef,
          name: retName,
          category: productCategory,
          quantity: retQty,
        });
      }
    }
    if (returnedBatch.length === 0) {
      toast.error('Please select or enter at least one Returned Product Name.');
      return;
    }
    if (!trimmedReason) {
      toast.error('Please enter or select a reason.');
      return;
    }

    const replacementBatch: Array<{
      orderNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
    }> = [
      ...selectedReplacementItems.map((item) => ({
        orderNumber: item.orderNumber,
        name: item.name,
        category: item.category,
        quantity: item.quantity,
      })),
    ];
    if (repName) {
      if (!trimmedRef) {
        toast.error('Please enter an Order Number before selecting a product.');
        document.getElementById('exc-order-ref')?.focus();
        return;
      }
      const repQty = Math.floor(Number(inlineRepQty) || 0);
      if (repQty <= 0) {
        toast.error('Replacement Qty must be greater than 0.');
        return;
      }
      const existingIdx = replacementBatch.findIndex(
        (item) =>
          item.orderNumber === trimmedRef &&
          item.name.toLowerCase() === repName.toLowerCase(),
      );
      const existingItem = existingIdx >= 0 ? replacementBatch[existingIdx] : undefined;
      if (existingItem) {
        replacementBatch[existingIdx] = {
          ...existingItem,
          quantity: existingItem.quantity + repQty,
        };
      } else {
        replacementBatch.push({
          orderNumber: trimmedRef,
          name: repName,
          category: replaceCategory,
          quantity: repQty,
        });
      }
    }
    if (replacementBatch.length === 0) {
      toast.error('Please select or enter at least one Replacement Product Name.');
      return;
    }

    const usedCodes = new Set(state.products.map((p) => p.code.toUpperCase()));
    const extraProducts: Product[] = [];

    const resolvedReturns = returnedBatch.map((item) => ({
      orderNumber: item.orderNumber,
      prod: resolveOrCreateProduct(item.name, item.category, date, usedCodes, extraProducts),
      quantity: item.quantity,
    }));
    const resolvedReplacements = replacementBatch.map((item) => ({
      orderNumber: item.orderNumber,
      prod: resolveOrCreateProduct(item.name, item.category, date, usedCodes, extraProducts),
      quantity: item.quantity,
    }));

    const customerId = '';

    for (const item of resolvedReturns) {
      const matchingReplacements = resolvedReplacements.filter(
        (rep) => rep.orderNumber === item.orderNumber,
      );
      const summarySource =
        matchingReplacements.length > 0 ? matchingReplacements : resolvedReplacements;
      const itemReplacementSummary = summarySource
        .map((rep) => `${rep.prod.name} (${rep.prod.code}) −${rep.quantity} pcs`)
        .join(', ');

      addReturn({
        date,
        type: 'sales_return',
        originalRef: item.orderNumber,
        productId: item.prod.id,
        quantity: item.quantity,
        reason: `[Exchange → ${itemReplacementSummary}] ${trimmedReason}`,
      });
    }

    for (const item of resolvedReplacements) {
      addSale({
        date,
        invoiceNo: `EX-${item.orderNumber}`,
        customerId,
        productId: item.prod.id,
        quantity: item.quantity,
        salesperson: 'Exchange Desk',
        courier: replaceCourier,
        note: `Exchange replacement for ${item.orderNumber}`,
      });
    }

    const totalRet = resolvedReturns.reduce((s, item) => s + item.quantity, 0);
    const totalRep = resolvedReplacements.reduce((s, item) => s + item.quantity, 0);
    if (resolvedReturns.length === 1 && resolvedReplacements.length === 1) {
      toast.success(
        `Exchange recorded: +${totalRet} pcs ${resolvedReturns[0]!.prod.name} / −${totalRep} pcs ${resolvedReplacements[0]!.prod.name}`,
      );
    } else {
      toast.success(
        `Exchange recorded: +${totalRet} pcs (${resolvedReturns.length} returned) / −${totalRep} pcs (${resolvedReplacements.length} replacement)`,
      );
    }
    setDialogOpen(false);
  };

  const handleDelete = (entry: ReturnEntry) => {
    deleteReturn(entry.id);
    const remainingSameOrderReturns = state.returns.filter(
      (r) =>
        r.id !== entry.id &&
        isExchangeEntry(r) &&
        r.originalRef.toLowerCase() === entry.originalRef.toLowerCase() &&
        r.date === entry.date,
    );
    if (remainingSameOrderReturns.length === 0) {
      const expectedInvoiceNo = `EX-${entry.originalRef}`.toLowerCase();
      const pairedSales = state.sales.filter(
        (s) =>
          (s.invoiceNo.toLowerCase() === expectedInvoiceNo &&
            s.date === entry.date &&
            s.salesperson === 'Exchange Desk') ||
          (s.trackingNo?.toLowerCase() === entry.originalRef.toLowerCase() &&
            s.salesperson === 'Exchange Desk'),
      );
      const fallbackSales =
        pairedSales.length > 0
          ? pairedSales
          : state.sales.filter((s) => s.invoiceNo.toLowerCase() === expectedInvoiceNo);
      for (const s of fallbackSales) {
        deleteSale(s.id);
      }
    }
    toast.success(`Removed exchange ${entry.originalRef}`);
  };

  const exportExchangesPDF = (list: ReturnEntry[], title: string, subtitle: string) => {
    const total = list.reduce((s, r) => s + r.quantity, 0);
    exportToPDF({
      company: state.company,
      title,
      subtitle,
      filename: `exchanges-${todayISO()}`,
      summary: [
        { label: 'Exchange Orders', value: String(list.length) },
        { label: 'Returned In', value: `+${total.toLocaleString('en-IN')} pcs`, tone: 'success' },
      ],
      headers: ['Date', 'Order Number', 'CN Number', 'Product Entered', 'Qty In', 'Exchange Details'],
      rows: [
        ...list.map((ex) => {
          const prod = productsById[ex.productId];
          return [
            formatDate(ex.date),
            ex.originalRef,
            prod?.code ?? '—',
            prod?.name ?? ex.productId,
            `+${ex.quantity} pcs`,
            ex.reason,
          ];
        }),
        ['TOTAL', `${list.length} orders`, '', '', `+${total} pcs`, ''],
      ],
      orientation: 'landscape',
    });
  };

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl lg:text-3xl">
            Order Exchanges
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Track exchanged orders, returned garments added back to stock, and replacement pieces
            dispatched.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="date"
                aria-label="Filter exchanges by date"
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
            onClick={() =>
              exportExchangesPDF(
                filteredExchanges,
                'Order Exchanges Report',
                dateFilter ? `Filtered date: ${formatDate(dateFilter)}` : 'All order exchanges',
              )
            }
            className="rounded-xl text-xs sm:text-sm"
          >
            <Download className="mr-1.5 h-4 w-4" />
            Export PDF
          </Button>
          {canEdit && (
            <Button
              onClick={openModal}
              className="rounded-xl bg-primary text-xs text-primary-foreground hover:bg-primary/90 sm:text-sm"
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Record Exchange
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Exchanged Orders
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <ArrowLeftRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-lg font-bold tabular-nums sm:text-2xl">
            {kpis.totalOrders}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Returned In
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-lg font-bold tabular-nums text-success sm:text-2xl">
            +{kpis.totalReturnedIn.toLocaleString('en-IN')} pcs
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Products Exchanged
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-foreground">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-lg font-bold tabular-nums sm:text-2xl">
            {kpis.uniqueProducts}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Latest Exchange
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <CalendarDays className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-base font-bold tabular-nums sm:text-xl">
            {kpis.latestDate ? formatDate(kpis.latestDate) : '—'}
          </p>
        </div>
      </div>

      {/* Filters & Exchanges Table */}
      <div className="card-surface space-y-4 p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full lg:max-w-md lg:flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order number, CN number, product, or replacement details..."
              className="rounded-xl pl-9 text-xs sm:text-sm"
            />
          </div>
        </div>

        <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>Order Number</TableHead>
                <TableHead>CN Number</TableHead>
                <TableHead>Returned Product</TableHead>
                <TableHead className="text-right">Qty In</TableHead>
                <TableHead>Exchange &amp; Replacement Details</TableHead>
                {canEdit && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredExchanges.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canEdit ? 7 : 6}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No order exchanges recorded yet. Click &ldquo;Record Exchange&rdquo; to log one.
                  </TableCell>
                </TableRow>
              ) : (
                filteredExchanges.map((ex) => {
                  const prod = productsById[ex.productId];
                  return (
                    <TableRow key={ex.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        <DateWithTimeAgo date={ex.date} createdAt={ex.createdAt} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-semibold">
                        {ex.originalRef}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-semibold">
                        {prod?.code ?? '—'}
                      </TableCell>
                      <TableCell className="min-w-[160px] text-sm font-medium">
                        {prod?.name ?? ex.productId}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        <span className="inline-flex items-center rounded-full bg-lime-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                          +{ex.quantity} pcs
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[320px] text-xs text-muted-foreground">
                        {ex.reason}
                      </TableCell>
                      {canEdit && (
                        <TableCell className="whitespace-nowrap text-right">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                            title="Delete Exchange"
                            onClick={() => handleDelete(ex)}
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
            {filteredExchanges.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="text-xs font-semibold sm:text-sm">
                    Total Exchanges ({filteredExchanges.length} order
                    {filteredExchanges.length === 1 ? '' : 's'})
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-success">
                    +{kpis.totalReturnedIn.toLocaleString('en-IN')} pcs
                  </TableCell>
                  <TableCell colSpan={canEdit ? 2 : 1} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </div>

      {/* Daily Exchange Totals */}
      {dailyExchangeTotals.length > 0 && (
        <div className="card-surface space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-xs font-semibold sm:text-sm">Daily Exchange Totals</h2>
            </div>
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter('')}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
                Show all dates
              </button>
            )}
          </div>

          <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Exchanges</TableHead>
                  <TableHead className="text-right">Returned In</TableHead>
                  <TableHead className="text-right">Export</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyExchangeTotals.map((day) => {
                  const active = dateFilter === day.date;
                  return (
                    <TableRow
                      key={day.date}
                      onClick={() => setDateFilter(active ? '' : day.date)}
                      className={`cursor-pointer transition-colors ${
                        active ? 'bg-lime-soft/60 hover:bg-lime-soft/80' : ''
                      }`}
                    >
                      <TableCell className="whitespace-nowrap text-xs font-medium sm:text-sm">
                        {formatDate(day.date)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-muted-foreground sm:text-sm">
                        {day.orders}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        <span className="inline-flex items-center rounded-full bg-lime-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                          +{day.unitsIn} pcs
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 rounded-lg px-2.5 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            const dayList = exchangeEntries.filter((ex) => ex.date === day.date);
                            exportExchangesPDF(
                              dayList,
                              `Daily Exchange Report — ${formatDate(day.date)}`,
                              `Order exchanges recorded on ${formatDate(day.date)}`,
                            );
                          }}
                        >
                          <Download className="mr-1 h-3.5 w-3.5" />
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

      {/* Record Exchange Dialog (exact design from Returns & Exchanges Exchange tab) */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto rounded-3xl border-border bg-card p-4 sm:max-w-2xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold sm:text-xl">
              Record Exchange
            </DialogTitle>
            <DialogDescription className="sr-only">
              Record a product exchange (returned stock in and replacement stock out).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Row 1: Order Number + Returned Product Name */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="exc-order-ref">Order Number *</Label>
                <div className="relative">
                  <Input
                    id="exc-order-ref"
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
                    required={
                      selectedReturnedItems.length === 0 &&
                      selectedReplacementItems.length === 0
                    }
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
                <Label htmlFor="exc-product-name">Returned Product Name *</Label>
                <GarmentNameCombobox
                  id="exc-product-name"
                  value={productName}
                  onChange={setProductName}
                  onSelectOption={(option) => {
                    if (!orderRef.trim()) {
                      toast.error('Please enter an Order Number before selecting a product.');
                      document.getElementById('exc-order-ref')?.focus();
                      return;
                    }
                    setProductName(option.name);
                    setProductCategory(option.category);
                  }}
                  inlineQty={inlineRetQty}
                  onInlineQtyChange={setInlineRetQty}
                  onQueueCurrent={handleQueueReturnedProduct}
                  required={selectedReturnedItems.length === 0}
                />

                {selectedReturnedItems.length > 0 && (
                  <div className="mt-2 space-y-1.5 rounded-2xl border border-border bg-secondary/35 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                      <span>Selected Products ({selectedReturnedItems.length})</span>
                      <span className="tabular-nums text-foreground">
                        Total: {queuedReturnedTotalQty.toLocaleString('en-IN')} pcs
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedReturnedItems.map((item) => (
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
                              setSelectedReturnedItems((prev) =>
                                prev.filter((x) => x.id !== item.id),
                              )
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
                <Label htmlFor="exc-date">Date *</Label>
                <Input
                  id="exc-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exc-type">Type *</Label>
                <select
                  id="exc-type"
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
                <Label htmlFor="exc-unit">Unit</Label>
                <Input
                  id="exc-unit"
                  value="Piece (pcs)"
                  readOnly
                  className="rounded-xl bg-secondary/40 text-muted-foreground"
                />
              </div>
            </div>

            {/* Row 3: Returned Qty (+Stock) + Reason */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="exc-qty">Returned Qty (+Stock) *</Label>
                <div
                  id="exc-qty"
                  className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-input bg-secondary/40 px-3 shadow-sm"
                >
                  <span className="rounded-full bg-lime-soft px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                    {productName.trim()
                      ? `${productName.trim()} (${productCategory}): ${returnedStockInfo.productTotal.toLocaleString('en-IN')} pcs`
                      : `${productCategory}: ${returnedStockInfo.categoryTotal.toLocaleString('en-IN')} pcs`}
                  </span>
                  {selectedReturnedItems.length > 0 && (
                    <span className="text-xs font-semibold tabular-nums text-foreground">
                      +{queuedReturnedTotalQty.toLocaleString('en-IN')} pcs
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exc-reason">Reason *</Label>
                <Input
                  id="exc-reason"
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
              {EXCHANGE_REASON_CHIPS.map((chip) => {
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

            {/* Replacement Product (−Stock Out) */}
            <div className="space-y-3.5 rounded-2xl border border-border bg-secondary/30 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-muted-foreground" />
                  Replacement Product (−Stock Out)
                </span>
                <span className="rounded-full bg-peach-soft px-2 py-0.5 text-[10px] font-semibold text-peach">
                  Dispatched via Stock Out
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ex-product-name">Replacement Product Name *</Label>
                  <GarmentNameCombobox
                    id="ex-product-name"
                    value={replaceProductName}
                    onChange={setReplaceProductName}
                    onSelectOption={(option) => {
                      if (!orderRef.trim()) {
                        toast.error('Please enter an Order Number before selecting a product.');
                        document.getElementById('exc-order-ref')?.focus();
                        return;
                      }
                      setReplaceProductName(option.name);
                      setReplaceCategory(option.category);
                    }}
                    inlineQty={inlineRepQty}
                    onInlineQtyChange={setInlineRepQty}
                    onQueueCurrent={handleQueueReplacementProduct}
                    placeholder="Select or type replacement product..."
                    required={selectedReplacementItems.length === 0}
                  />

                  {selectedReplacementItems.length > 0 && (
                    <div className="mt-2 space-y-1.5 rounded-2xl border border-border bg-card/70 p-2.5">
                      <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                        <span>Selected Products ({selectedReplacementItems.length})</span>
                        <span className="tabular-nums text-foreground">
                          Total: {queuedReplacementTotalQty.toLocaleString('en-IN')} pcs
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedReplacementItems.map((item) => (
                          <div
                            key={`${item.orderNumber}::${item.name.toLowerCase()}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs shadow-2xs"
                          >
                            <span className="font-mono text-[11px] font-semibold text-foreground">
                              {item.orderNumber}
                            </span>
                            <span className="font-medium text-foreground">{item.name}</span>
                            <span className="rounded-full bg-lime-soft px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground">
                              −{item.quantity} pcs
                            </span>
                            <button
                              type="button"
                              aria-label={`Remove ${item.orderNumber} ${item.name}`}
                              onClick={() =>
                                setSelectedReplacementItems((prev) =>
                                  prev.filter((x) => x.id !== item.id),
                                )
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

                <div className="space-y-1.5">
                  <Label htmlFor="ex-type">Type *</Label>
                  <select
                    id="ex-type"
                    value={replaceCategory}
                    onChange={(e) => setReplaceCategory(e.target.value as ProductCategory)}
                    className="flex h-9 w-full rounded-xl border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="ex-qty">Replacement Qty (−Stock) *</Label>
                  <div
                    id="ex-qty"
                    className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-input bg-secondary/40 px-3 shadow-sm"
                  >
                    <span className="rounded-full bg-lime-soft px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                      {replaceProductName.trim()
                        ? `${replaceProductName.trim()} (${replaceCategory}): ${replaceStockInfo.productTotal.toLocaleString('en-IN')} pcs`
                        : `${replaceCategory}: ${replaceStockInfo.categoryTotal.toLocaleString('en-IN')} pcs`}
                    </span>
                    {selectedReplacementItems.length > 0 && (
                      <span className="text-xs font-semibold tabular-nums text-foreground">
                        −{queuedReplacementTotalQty.toLocaleString('en-IN')} pcs
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ex-courier">Courier *</Label>
                  <select
                    id="ex-courier"
                    value={replaceCourier}
                    onChange={(e) => setReplaceCourier(e.target.value)}
                    className="flex h-9 w-full rounded-xl border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    {COURIER_PRESETS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {exceedsExchangeStockInfo.exceeds && (
                <div className="flex items-start gap-2.5 rounded-2xl bg-peach-soft px-3.5 py-2.5 text-xs text-peach">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">Replacement quantity exceeds current stock!</p>
                    <p className="opacity-90">
                      Dispatching {exceedsExchangeStockInfo.requested} pcs of{' '}
                      {exceedsExchangeStockInfo.name} ({totalReplaceDispatchQty} pcs total
                      replacement), but only {exceedsExchangeStockInfo.available} pcs available in
                      inventory. You can still proceed if stock is being reconciled.
                    </p>
                  </div>
                </div>
              )}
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
                {selectedReturnedItems.length > 0 || selectedReplacementItems.length > 0
                  ? `Save Exchange (${Math.max(
                      1,
                      selectedReturnedItems.length + (productName.trim() ? 1 : 0),
                    )} in / ${Math.max(
                      1,
                      selectedReplacementItems.length + (replaceProductName.trim() ? 1 : 0),
                    )} out)`
                  : 'Save Exchange'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
