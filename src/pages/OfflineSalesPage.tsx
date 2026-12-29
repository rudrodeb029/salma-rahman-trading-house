import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Download,
  Plus,
  Search,
  Store,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { DateWithTimeAgo } from '@/components/ui/added-time';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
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
import { ALL_GARMENT_OPTIONS, PRODUCT_CATEGORIES } from '@/lib/garment-presets';
import type { GarmentOption } from '@/lib/garment-presets';
import { canMutate } from '@/lib/rbac';
import { useErp } from '@/store/erp-store';
import type { OfflineSale, OfflineSaleRecipientType, ProductCategory } from '@/types/erp';

type PeriodMode = 'day' | 'month' | 'year' | 'all';

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function generateNextOfflineRef(entries: OfflineSale[]): string {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  for (const item of entries) {
    const match = item.refNo.match(/(\d+)$/);
    if (match?.[1]) {
      const n = Number(match[1]);
      if (n > maxSeq) maxSeq = n;
    }
  }
  return `OFF-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = (Number(m) || 1) - 1;
  return `${MONTH_NAMES[idx] ?? m} ${y}`;
}

function formatAmount(val: number): string {
  return `৳${Math.round(val).toLocaleString('en-IN')}`;
}

function getEntryDisplayName(item: OfflineSale): string {
  if (item.recipientType === 'staff') {
    return item.staffName.trim() || 'Unknown Staff';
  }
  return (item.referenceName?.trim() || item.staffName.trim() || 'Unknown Reference');
}

interface PersonSummaryRow {
  name: string;
  pcs: number;
  amount: number;
  entries: number;
  productList: Array<{ name: string; qty: number }>;
}

function buildPersonSummary(items: OfflineSale[]): PersonSummaryRow[] {
  const map = new Map<
    string,
    { name: string; pcs: number; amount: number; entries: number; products: Map<string, number> }
  >();

  for (const item of items) {
    const display = getEntryDisplayName(item);
    const key = display.toLowerCase();
    let row = map.get(key);
    if (!row) {
      row = {
        name: display,
        pcs: 0,
        amount: 0,
        entries: 0,
        products: new Map(),
      };
      map.set(key, row);
    }
    row.pcs += item.quantity;
    row.amount += Number(item.amount) || 0;
    row.entries += 1;
    row.products.set(
      item.productName,
      (row.products.get(item.productName) ?? 0) + item.quantity,
    );
  }

  return Array.from(map.values())
    .map((r) => ({
      name: r.name,
      pcs: r.pcs,
      amount: r.amount,
      entries: r.entries,
      productList: Array.from(r.products.entries())
        .map(([name, qty]) => ({ name, qty }))
        .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => b.amount - a.amount || b.pcs - a.pcs || a.name.localeCompare(b.name));
}

export function OfflineSalesPage() {
  const { state, stockByProductId, addOfflineSale, deleteOfflineSale } = useErp();
  const canEdit = canMutate(state.currentRole, 'offline_sales');
  const entries = state.offlineSales ?? [];

  const stockByProductName = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of state.products) {
      const key = p.name.trim().toLowerCase();
      const current = stockByProductId[p.id]?.currentStock ?? p.openingStock;
      map.set(key, (map.get(key) ?? 0) + current);
    }
    return map;
  }, [state.products, stockByProductId]);

  const today = useMemo(() => todayISO(), []);
  const [periodMode, setPeriodMode] = useState<PeriodMode>('month');
  const [selectedDay, setSelectedDay] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(today.slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(today.slice(0, 4));
  const [recipientFilter, setRecipientFilter] = useState<'all' | OfflineSaleRecipientType>('all');
  const [personFilter, setPersonFilter] = useState<{
    type: OfflineSaleRecipientType;
    name: string;
  } | null>(null);
  const [search, setSearch] = useState('');

  // Modal state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [recipientType, setRecipientType] = useState<OfflineSaleRecipientType>('staff');
  const [staffName, setStaffName] = useState('');
  const [referenceName, setReferenceName] = useState('');
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState<ProductCategory>('T-Shirt');
  const [qty, setQty] = useState('1');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [nameDropdownOpen, setNameDropdownOpen] = useState(false);
  const [queuedItems, setQueuedItems] = useState<
    Array<{
      id: string;
      productName: string;
      category: ProductCategory;
      quantity: number;
      amount: number;
    }>
  >([]);

  useEffect(() => {
    if (dialogOpen) {
      setDate(periodMode === 'day' && selectedDay ? selectedDay : todayISO());
      setRecipientType('staff');
      setStaffName('');
      setReferenceName('');
      setProductName('');
      setProductCategory('T-Shirt');
      setQty('1');
      setAmount('');
      setNote('');
      setNameDropdownOpen(false);
      setQueuedItems([]);
    }
  }, [dialogOpen, periodMode, selectedDay]);

  const knownStaffNames = useMemo(() => {
    const set = new Set<string>();
    for (const item of entries) {
      if (item.recipientType === 'staff' && item.staffName.trim()) {
        set.add(item.staffName.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  const knownReferenceNames = useMemo(() => {
    const set = new Set<string>();
    for (const item of entries) {
      if (item.recipientType === 'staff_reference') {
        const ref = (item.referenceName || item.staffName).trim();
        if (ref) set.add(ref);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  const availableYears = useMemo(() => {
    const set = new Set<string>([today.slice(0, 4)]);
    for (const item of entries) {
      if (item.date && item.date.length >= 4) set.add(item.date.slice(0, 4));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries, today]);

  const filteredProductOptions = useMemo(() => {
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

  const periodLabel = useMemo(() => {
    if (periodMode === 'day') return formatDate(selectedDay);
    if (periodMode === 'month') return formatMonthLabel(selectedMonth);
    if (periodMode === 'year') return `Year ${selectedYear}`;
    return 'All Time';
  }, [periodMode, selectedDay, selectedMonth, selectedYear]);

  // Period-filtered entries
  const periodEntries = useMemo(() => {
    return entries.filter((item) => {
      if (periodMode === 'day') return item.date === selectedDay;
      if (periodMode === 'month') return item.date.startsWith(selectedMonth);
      if (periodMode === 'year') return item.date.startsWith(selectedYear);
      return true;
    });
  }, [entries, periodMode, selectedDay, selectedMonth, selectedYear]);

  // Separate Staff vs Reference entries for the active period
  const staffEntries = useMemo(
    () => periodEntries.filter((item) => item.recipientType === 'staff'),
    [periodEntries],
  );
  const referenceEntries = useMemo(
    () => periodEntries.filter((item) => item.recipientType === 'staff_reference'),
    [periodEntries],
  );

  // Separate summary tables
  const staffSummaryRows = useMemo(() => buildPersonSummary(staffEntries), [staffEntries]);
  const referenceSummaryRows = useMemo(
    () => buildPersonSummary(referenceEntries),
    [referenceEntries],
  );

  // KPI calculations (both qty in pcs and amount in ৳)
  const kpis = useMemo(() => {
    let staffPcs = 0;
    let staffAmount = 0;
    let refPcs = 0;
    let refAmount = 0;

    for (const item of staffEntries) {
      staffPcs += item.quantity;
      staffAmount += Number(item.amount) || 0;
    }
    for (const item of referenceEntries) {
      refPcs += item.quantity;
      refAmount += Number(item.amount) || 0;
    }

    return {
      totalPcs: staffPcs + refPcs,
      totalAmount: staffAmount + refAmount,
      staffPcs,
      staffAmount,
      refPcs,
      refAmount,
      entryCount: periodEntries.length,
      staffCount: staffSummaryRows.length,
      refCount: referenceSummaryRows.length,
    };
  }, [
    staffEntries,
    referenceEntries,
    periodEntries.length,
    staffSummaryRows.length,
    referenceSummaryRows.length,
  ]);

  // Product-wise summary (pure pcs + amount per product in selected period)
  const productSummaryRows = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        category: ProductCategory;
        staffPcs: number;
        refPcs: number;
        totalPcs: number;
        totalAmount: number;
      }
    >();

    for (const item of periodEntries) {
      const key = item.productName.trim().toLowerCase();
      let row = map.get(key);
      if (!row) {
        row = {
          name: item.productName.trim(),
          category: item.category,
          staffPcs: 0,
          refPcs: 0,
          totalPcs: 0,
          totalAmount: 0,
        };
        map.set(key, row);
      }
      if (item.recipientType === 'staff') row.staffPcs += item.quantity;
      else row.refPcs += item.quantity;
      row.totalPcs += item.quantity;
      row.totalAmount += Number(item.amount) || 0;
    }

    return Array.from(map.values()).sort(
      (a, b) => b.totalPcs - a.totalPcs || a.name.localeCompare(b.name),
    );
  }, [periodEntries]);

  const maxProductPcs = useMemo(
    () => Math.max(1, ...productSummaryRows.map((p) => p.totalPcs)),
    [productSummaryRows],
  );

  // Register-filtered entries
  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...periodEntries]
      .sort((a, b) => b.date.localeCompare(a.date) || b.refNo.localeCompare(a.refNo))
      .filter((item) => {
        if (recipientFilter !== 'all' && item.recipientType !== recipientFilter) return false;
        if (personFilter) {
          if (item.recipientType !== personFilter.type) return false;
          if (getEntryDisplayName(item).toLowerCase() !== personFilter.name.toLowerCase()) {
            return false;
          }
        }
        if (!q) return true;
        return (
          getEntryDisplayName(item).toLowerCase().includes(q) ||
          item.productName.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.refNo.toLowerCase().includes(q) ||
          (item.note?.toLowerCase().includes(q) ?? false)
        );
      });
  }, [periodEntries, recipientFilter, personFilter, search]);

  const filteredTotals = useMemo(
    () =>
      filteredEntries.reduce(
        (acc, item) => ({
          pcs: acc.pcs + item.quantity,
          amount: acc.amount + (Number(item.amount) || 0),
        }),
        { pcs: 0, amount: 0 },
      ),
    [filteredEntries],
  );

  const selectGarmentOption = (option: GarmentOption) => {
    setProductName(option.name);
    setProductCategory(option.category);
    setNameDropdownOpen(false);
  };

  const handleQueueProduct = () => {
    const trimmedName = productName.trim();
    if (!trimmedName) {
      toast.error('Please select or type a Product Name.');
      return;
    }
    const parsedQty = Math.floor(Number(qty) || 0);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      toast.error('Quantity must be greater than 0.');
      return;
    }
    const parsedAmount =
      recipientType === 'staff_reference' ? Math.max(0, Number(amount) || 0) : 0;
    setQueuedItems((prev) => {
      const idx = prev.findIndex(
        (x) => x.productName.toLowerCase() === trimmedName.toLowerCase(),
      );
      if (idx >= 0) {
        return prev.map((x, i) =>
          i === idx
            ? {
                ...x,
                quantity: x.quantity + parsedQty,
                amount: x.amount + parsedAmount,
                category: productCategory,
              }
            : x,
        );
      }
      return [
        ...prev,
        {
          id: `${trimmedName.toLowerCase()}-${Date.now()}`,
          productName: trimmedName,
          category: productCategory,
          quantity: parsedQty,
          amount: parsedAmount,
        },
      ];
    });
    setProductName('');
    setQty('1');
    setAmount('');
    setNameDropdownOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedStaff = staffName.trim();
    const trimmedRef = referenceName.trim();

    if (recipientType === 'staff' && !trimmedStaff) {
      toast.error('Please enter the Office Staff name.');
      return;
    }
    if (recipientType === 'staff_reference' && !trimmedRef) {
      toast.error('Please enter the Reference Person name.');
      return;
    }

    const batch = [...queuedItems];
    const activeName = productName.trim();
    if (activeName) {
      const parsedQty = Math.floor(Number(qty) || 0);
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        toast.error('Quantity must be greater than 0.');
        return;
      }
      const parsedAmount =
        recipientType === 'staff_reference' ? Math.max(0, Number(amount) || 0) : 0;
      const existingIdx = batch.findIndex(
        (x) => x.productName.toLowerCase() === activeName.toLowerCase(),
      );
      if (existingIdx >= 0) {
        batch[existingIdx] = {
          ...batch[existingIdx]!,
          quantity: batch[existingIdx]!.quantity + parsedQty,
          amount: batch[existingIdx]!.amount + parsedAmount,
        };
      } else {
        batch.push({
          id: `${activeName.toLowerCase()}-${Date.now()}`,
          productName: activeName,
          category: productCategory,
          quantity: parsedQty,
          amount: parsedAmount,
        });
      }
    }

    if (batch.length === 0) {
      toast.error('Please select or enter at least one product.');
      return;
    }

    const resolvedDate = date || todayISO();
    const firstRef = generateNextOfflineRef(entries);
    const prefix = firstRef.slice(0, firstRef.lastIndexOf('-') + 1);
    const startSeq = Number(firstRef.slice(firstRef.lastIndexOf('-') + 1)) || 1;
    let totalRecordedPcs = 0;
    let totalRecordedAmount = 0;

    batch.forEach((item, idx) => {
      const entryAmount = recipientType === 'staff_reference' ? item.amount : undefined;
      const targetName = item.productName.trim().toLowerCase();
      let matchedProductId: string | undefined;
      let bestStock = -Infinity;
      for (const p of state.products) {
        if (p.name.trim().toLowerCase() !== targetName) continue;
        const cur = stockByProductId[p.id]?.currentStock ?? p.openingStock;
        const score = (p.category === item.category ? 1_000_000 : 0) + cur;
        if (score > bestStock) {
          bestStock = score;
          matchedProductId = p.id;
        }
      }
      addOfflineSale({
        date: resolvedDate,
        refNo: `${prefix}${String(startSeq + idx).padStart(3, '0')}`,
        recipientType,
        staffName: recipientType === 'staff' ? trimmedStaff : '',
        referenceName: recipientType === 'staff_reference' ? trimmedRef : undefined,
        productId: matchedProductId,
        productName: item.productName,
        category: item.category,
        quantity: item.quantity,
        amount: entryAmount,
        note: note.trim() || undefined,
      });
      totalRecordedPcs += item.quantity;
      totalRecordedAmount += entryAmount ?? 0;
    });

    const labelName = recipientType === 'staff' ? trimmedStaff : trimmedRef;
    toast.success(
      `Recorded ${totalRecordedPcs.toLocaleString('en-IN')} pcs${
        totalRecordedAmount > 0 ? ` (${formatAmount(totalRecordedAmount)})` : ''
      } for ${labelName}`,
    );
    setDialogOpen(false);
  };

  const handleDelete = (item: OfflineSale) => {
    deleteOfflineSale(item.id);
    toast.success(`Deleted offline sale ${item.refNo}`);
  };

  const handleExportPDF = () => {
    const rows: (string | number)[][] = filteredEntries.map((item) => [
      formatDate(item.date),
      item.refNo,
      item.recipientType === 'staff' ? 'Office Staff' : 'Staff Reference',
      getEntryDisplayName(item),
      `${item.productName} (${item.category})`,
      `${item.quantity} pcs`,
      item.recipientType === 'staff_reference' ? formatAmount(Number(item.amount) || 0) : '—',
      item.note || '—',
    ]);

    if (filteredEntries.length > 0) {
      rows.push([
        'TOTAL',
        `${filteredEntries.length} entries`,
        '',
        '',
        '',
        `${filteredTotals.pcs.toLocaleString('en-IN')} pcs`,
        formatAmount(filteredTotals.amount),
        '',
      ]);
    }

    exportToPDF({
      filename: `offline-sales-${periodMode}-${todayISO()}`,
      title: `Offline Sales — ${periodLabel}`,
      subtitle: `${filteredEntries.length} entry(s) • Staff: ${kpis.staffPcs} pcs (${formatAmount(kpis.staffAmount)}) • Reference: ${kpis.refPcs} pcs (${formatAmount(kpis.refAmount)})`,
      headers: [
        'Date',
        'Ref No',
        'Type',
        'Name',
        'Product',
        'Qty (pcs)',
        'Amount',
        'Note',
      ],
      rows,
      company: state.company,
      summary: [
        {
          label: 'Total Offline Sales',
          value: `${kpis.totalPcs.toLocaleString('en-IN')} pcs · ${formatAmount(kpis.totalAmount)}`,
        },
        {
          label: 'Office Staff Sales',
          value: `${kpis.staffPcs.toLocaleString('en-IN')} pcs · ${formatAmount(kpis.staffAmount)}`,
        },
        {
          label: 'Reference Sales',
          value: `${kpis.refPcs.toLocaleString('en-IN')} pcs · ${formatAmount(kpis.refAmount)}`,
        },
      ],
      orientation: 'landscape',
    });
    toast.success(`Opened Offline Sales PDF (${filteredEntries.length} entries)`);
  };

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl lg:text-3xl">
            Offline Sales
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Office staff &amp; reference sales summary ({periodLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              onClick={() => setDialogOpen(true)}
              className="h-9 rounded-full px-4 text-xs sm:h-10 sm:px-5 sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Add Offline Sale
            </Button>
          )}
        </div>
      </div>

      {/* Period & Calendar Bar */}
      <div className="card-surface flex flex-col gap-3 p-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'day', label: 'Day' },
              { id: 'month', label: 'Monthly' },
              { id: 'year', label: 'Yearly' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((tab) => {
            const active = periodMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriodMode(tab.id)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition sm:text-sm ${
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="date"
              aria-label="Filter offline sales by calendar date"
              value={selectedDay}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedDay(e.target.value);
                  setSelectedMonth(e.target.value.slice(0, 7));
                  setSelectedYear(e.target.value.slice(0, 4));
                  setPeriodMode('day');
                }
              }}
              className="h-9 rounded-full border bg-card/90 pl-8 pr-3 text-xs font-medium text-foreground shadow-xs outline-none transition hover:bg-card focus:border-primary sm:text-sm"
            />
          </div>

          {periodMode === 'month' && (
            <input
              type="month"
              aria-label="Select month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              className="h-9 rounded-full border bg-card/90 px-3 text-xs font-medium text-foreground shadow-xs outline-none transition hover:bg-card focus:border-primary sm:text-sm"
            />
          )}

          {periodMode === 'year' && (
            <select
              aria-label="Select year"
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="h-9 rounded-full border bg-card/90 px-3.5 text-xs font-medium text-foreground shadow-xs outline-none transition hover:bg-card focus:border-primary sm:text-sm"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* KPI Strip — Total, Office Staff, Reference, Total Amount */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-surface min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Total Offline Qty
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <Store className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
            {kpis.totalPcs.toLocaleString('en-IN')} pcs
          </p>
          <p className="mt-1 text-[11px] font-medium tabular-nums text-muted-foreground">
            {formatAmount(kpis.totalAmount)} · {kpis.entryCount} record
            {kpis.entryCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="card-surface min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Office Staff Sales
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl font-bold tracking-tight tabular-nums sm:text-2xl">
            {kpis.staffPcs.toLocaleString('en-IN')} pcs
          </p>
          <p className="mt-1 text-[11px] font-medium tabular-nums text-muted-foreground">
            {kpis.staffCount} staff
          </p>
        </div>

        <div className="card-surface min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Reference Sales
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-peach-soft text-peach">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl font-bold tracking-tight tabular-nums text-peach sm:text-2xl">
            {kpis.refPcs.toLocaleString('en-IN')} pcs
          </p>
          <p className="mt-1 text-[11px] font-medium tabular-nums text-muted-foreground">
            {kpis.refCount} reference{kpis.refCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="card-surface min-w-0 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-muted-foreground">
              Reference Amount
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2.5 text-xl font-bold tracking-tight tabular-nums text-success sm:text-2xl">
            {formatAmount(kpis.refAmount)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">{periodLabel}</p>
        </div>
      </div>

      {/* Separate Office Staff Sales & Reference Sales Sections */}
      <div className="grid gap-4 sm:gap-5 xl:grid-cols-2">
        {/* Section 1: Office Staff Sales */}
        <section className="card-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-foreground">
                <UserCheck className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-sm font-semibold sm:text-base">Office Staff Sales</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-lime-soft px-2.5 py-0.5 text-xs font-semibold tabular-nums text-success">
                {kpis.staffPcs.toLocaleString('en-IN')} pcs
              </span>
            </div>
          </div>

          {staffSummaryRows.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground sm:text-sm">
              No office staff sales recorded for {periodLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Office Staff</TableHead>
                    <TableHead className="text-right">Qty (pcs)</TableHead>
                    <TableHead>Products</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {staffSummaryRows.map((row) => {
                    const active =
                      personFilter?.type === 'staff' &&
                      personFilter.name.toLowerCase() === row.name.toLowerCase();
                    return (
                      <TableRow
                        key={row.name}
                        onClick={() =>
                          setPersonFilter(active ? null : { type: 'staff', name: row.name })
                        }
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-lime-soft/60 hover:bg-lime-soft/80' : ''
                        }`}
                      >
                        <TableCell className="whitespace-nowrap font-medium text-xs sm:text-sm">
                          {row.name}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-xs text-success sm:text-sm">
                          {row.pcs} pcs
                        </TableCell>
                        <TableCell className="min-w-[140px]">
                          <div className="flex flex-wrap gap-1">
                            {row.productList.map((p) => (
                              <span
                                key={p.name}
                                className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-foreground"
                              >
                                {p.name}: {p.qty}
                              </span>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        {/* Section 2: Reference Sales */}
        <section className="card-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-peach-soft text-peach">
                <Users className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-sm font-semibold sm:text-base">Reference Sales</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold tabular-nums">
                {kpis.refPcs.toLocaleString('en-IN')} pcs
              </span>
              <span className="rounded-full bg-peach-soft px-2.5 py-0.5 text-xs font-semibold tabular-nums text-peach">
                {formatAmount(kpis.refAmount)}
              </span>
            </div>
          </div>

          {referenceSummaryRows.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground sm:text-sm">
              No reference sales recorded for {periodLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Reference Name</TableHead>
                    <TableHead className="text-right">Qty (pcs)</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Products</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {referenceSummaryRows.map((row) => {
                    const active =
                      personFilter?.type === 'staff_reference' &&
                      personFilter.name.toLowerCase() === row.name.toLowerCase();
                    return (
                      <TableRow
                        key={row.name}
                        onClick={() =>
                          setPersonFilter(
                            active ? null : { type: 'staff_reference', name: row.name },
                          )
                        }
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-peach-soft/60 hover:bg-peach-soft/80' : ''
                        }`}
                      >
                        <TableCell className="whitespace-nowrap font-medium text-xs sm:text-sm">
                          {row.name}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right tabular-nums text-xs sm:text-sm">
                          {row.pcs} pcs
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-xs text-peach sm:text-sm">
                          {formatAmount(row.amount)}
                        </TableCell>
                        <TableCell className="min-w-[140px]">
                          <div className="flex flex-wrap gap-1">
                            {row.productList.map((p) => (
                              <span
                                key={p.name}
                                className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-medium text-foreground"
                              >
                                {p.name}: {p.qty}
                              </span>
                            ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>

      {/* Product-wise Quantity & Amount Summary */}
      {productSummaryRows.length > 0 && (
        <section className="card-surface p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold sm:text-base">Products Calculation</h2>
            <span className="rounded-full bg-lime-soft px-2.5 py-0.5 text-xs font-semibold tabular-nums text-success">
              {kpis.totalPcs.toLocaleString('en-IN')} pcs · {formatAmount(kpis.totalAmount)}
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {productSummaryRows.map((p) => {
              const widthPct = Math.max(10, Math.round((p.totalPcs / maxProductPcs) * 100));
              return (
                <div key={p.name} className="rounded-2xl bg-secondary/30 p-3">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-foreground">{p.name}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-foreground">
                      {p.totalPcs} pcs · {formatAmount(p.totalAmount)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="bar-lime h-full rounded-full transition-all duration-300"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] tabular-nums text-muted-foreground">
                    Staff: {p.staffPcs} pcs · Reference: {p.refPcs} pcs
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Offline Sales Register Table */}
      <div className="card-surface space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, product, ref no..."
              className="rounded-full pl-9 text-xs sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Types' },
                { id: 'staff', label: 'Office Staff' },
                { id: 'staff_reference', label: 'Staff Reference' },
              ] as const
            ).map((f) => {
              const active = recipientFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRecipientFilter(f.id)}
                  className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'bg-secondary/70 text-muted-foreground hover:bg-secondary hover:text-foreground'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}

            {personFilter && (
              <button
                type="button"
                onClick={() => setPersonFilter(null)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-lime-soft px-3 py-1.5 text-xs font-semibold text-success"
              >
                {personFilter.type === 'staff' ? 'Staff' : 'Ref'}: {personFilter.name}
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>Ref No</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">Qty (pcs)</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Note</TableHead>
                {canEdit && <TableHead className="text-right">Action</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredEntries.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canEdit ? 9 : 8}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No offline sales match the selected period or filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredEntries.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                      <DateWithTimeAgo date={item.date} createdAt={item.createdAt} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs font-semibold">
                      {item.refNo}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {item.recipientType === 'staff' ? (
                        <span className="inline-flex rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                          Office Staff
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-peach-soft px-2.5 py-0.5 text-[11px] font-medium text-peach">
                          Staff Reference
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-medium text-xs sm:text-sm">
                      {getEntryDisplayName(item)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="text-xs font-medium sm:text-sm">{item.productName}</div>
                      <div className="text-[11px] text-muted-foreground">{item.category}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      <span className="inline-flex rounded-full bg-lime-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                        {item.quantity} pcs
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-xs sm:text-sm">
                      {item.recipientType === 'staff_reference'
                        ? formatAmount(Number(item.amount) || 0)
                        : '—'}
                    </TableCell>
                    <TableCell className="max-w-[200px] text-xs text-muted-foreground">
                      {item.note || '—'}
                    </TableCell>
                    {canEdit && (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                          title="Delete Entry"
                          onClick={() => handleDelete(item)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
            {filteredEntries.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={5} className="text-xs font-semibold sm:text-sm">
                    Total ({filteredEntries.length} record{filteredEntries.length === 1 ? '' : 's'})
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-success">
                    {filteredTotals.pcs.toLocaleString('en-IN')} pcs
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-foreground">
                    {formatAmount(filteredTotals.amount)}
                  </TableCell>
                  <TableCell colSpan={canEdit ? 2 : 1} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </div>

      {/* Add Offline Sale Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] overflow-y-auto rounded-3xl border-border bg-card p-4 sm:max-w-xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold sm:text-xl">
              Add Offline Sale
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Recipient Type Toggle */}
            <div className="space-y-1.5">
              <Label>Taken By *</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRecipientType('staff')}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition sm:text-sm ${
                    recipientType === 'staff'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground hover:bg-secondary'
                  }`}
                >
                  <UserCheck className="h-4 w-4" />
                  Office Staff
                </button>
                <button
                  type="button"
                  onClick={() => setRecipientType('staff_reference')}
                  className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition sm:text-sm ${
                    recipientType === 'staff_reference'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-card text-foreground hover:bg-secondary'
                  }`}
                >
                  <Users className="h-4 w-4" />
                  Staff Reference
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="off-date">Date *</Label>
                <Input
                  id="off-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>

              {recipientType === 'staff' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="off-staff">Office Staff Name *</Label>
                  <Input
                    id="off-staff"
                    list="known-office-staff"
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Enter office staff name..."
                    className="rounded-xl"
                    required
                  />
                  <datalist id="known-office-staff">
                    {knownStaffNames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="off-ref">Reference Person Name *</Label>
                  <Input
                    id="off-ref"
                    list="known-reference-names"
                    value={referenceName}
                    onChange={(e) => setReferenceName(e.target.value)}
                    placeholder="Enter reference person name..."
                    className="rounded-xl"
                    required
                  />
                  <datalist id="known-reference-names">
                    {knownReferenceNames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>
              )}
            </div>

            {/* Product Picker */}
            <div className="space-y-1.5">
              <Label htmlFor="off-product">Product Name *</Label>
              <div className="relative">
                <Input
                  id="off-product"
                  value={productName}
                  onFocus={() => setNameDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setNameDropdownOpen(false), 150)}
                  onChange={(e) => {
                    setProductName(e.target.value);
                    setNameDropdownOpen(true);
                  }}
                  placeholder="Select or type product name..."
                  className="rounded-xl pr-9"
                  autoComplete="off"
                />
                <button
                  type="button"
                  onClick={() => setNameDropdownOpen((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Toggle product list"
                >
                  <ChevronDown className="h-4 w-4" />
                </button>

                {nameDropdownOpen && (
                  <div className="absolute z-50 mt-1.5 max-h-56 w-full overflow-y-auto rounded-2xl border border-border bg-card p-1.5 shadow-lg">
                    {filteredProductOptions.map((option) => {
                      const selected =
                        productName.trim().toLowerCase() === option.name.toLowerCase();
                      const availableStock =
                        stockByProductName.get(option.name.toLowerCase()) ?? 0;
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
                          <span className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                                selected
                                  ? 'bg-primary-foreground/20 text-primary-foreground'
                                  : availableStock > 0
                                    ? 'bg-lime-soft text-success'
                                    : 'bg-peach-soft text-peach'
                              }`}
                            >
                              {availableStock.toLocaleString('en-IN')} pcs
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
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div
              className={`grid grid-cols-1 gap-3 ${
                recipientType === 'staff_reference' ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
              }`}
            >
              <div className="space-y-1.5">
                <Label htmlFor="off-cat">Type *</Label>
                <select
                  id="off-cat"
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
                <Label htmlFor="off-qty">Qty (pcs) *</Label>
                <Input
                  id="off-qty"
                  type="number"
                  min={1}
                  step={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="rounded-xl tabular-nums"
                />
              </div>

              {recipientType === 'staff_reference' && (
                <div className="space-y-1.5">
                  <Label htmlFor="off-amount">Amount (৳)</Label>
                  <Input
                    id="off-amount"
                    type="number"
                    min={0}
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0"
                    className="rounded-xl tabular-nums"
                  />
                </div>
              )}

              <div className="flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleQueueProduct}
                  className="h-9 w-full rounded-xl text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </Button>
              </div>
            </div>

            {queuedItems.length > 0 && (
              <div className="space-y-1.5 rounded-2xl border border-border bg-secondary/35 p-2.5">
                <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                  <span>Queued Products ({queuedItems.length})</span>
                  <span className="tabular-nums text-foreground">
                    {queuedItems.reduce((sum, x) => sum + x.quantity, 0).toLocaleString('en-IN')}{' '}
                    pcs ·{' '}
                    {formatAmount(queuedItems.reduce((sum, x) => sum + x.amount, 0))}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {queuedItems.map((item) => (
                    <span
                      key={item.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs"
                    >
                      <span className="font-medium">{item.productName}</span>
                      <span className="rounded-full bg-lime-soft px-1.5 py-0.5 text-[10px] font-semibold text-success">
                        {item.quantity} pcs
                      </span>
                      {item.amount > 0 && (
                        <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">
                          {formatAmount(item.amount)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setQueuedItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="off-note">Note (Optional)</Label>
              <Input
                id="off-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional remark..."
                className="rounded-xl"
              />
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
              <Button type="submit" className="rounded-full">
                Save Offline Sale
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
