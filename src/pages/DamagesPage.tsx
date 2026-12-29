import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  Check,
  ChevronDown,
  Download,
  Flame,
  Package,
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
import type { DamageEntry, Product, ProductCategory } from '@/types/erp';

const DAMAGE_REASON_PRESETS = [
  'Fabric tear during handling',
  'Stain / water damage in store',
  'Stitching or zipper defect',
  'Transit / packaging damage',
];

export function DamagesPage() {
  const { state, stockByProductId, addProduct, addDamage, deleteDamage } = useErp();
  const canEdit = canMutate(state.currentRole, 'damages');

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  const [cnNumber, setCnNumber] = useState('');
  const [productName, setProductName] = useState('');
  const [productCategory, setProductCategory] = useState<ProductCategory>('T-Shirt');
  const [damageDate, setDamageDate] = useState(todayISO());
  const [inlineQty, setInlineQty] = useState('1');
  const [selectedItems, setSelectedItems] = useState<
    Array<{
      id: string;
      cnNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
      matchedProductId?: string | undefined;
    }>
  >([]);
  const [damageReason, setDamageReason] = useState('');
  const [nameDropdownOpen, setNameDropdownOpen] = useState(false);

  const productsById = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of state.products) {
      map[p.id] = p;
    }
    return map;
  }, [state.products]);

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

  const matchedCnProduct = useMemo(() => {
    const trimmed = cnNumber.trim().toLowerCase();
    if (!trimmed) return undefined;
    return state.products.find((p) => p.code.toLowerCase() === trimmed);
  }, [cnNumber, state.products]);

  const selectedProductStock = useMemo(() => {
    const nameKey = productName.trim().toLowerCase();
    let productTotal = 0;
    let categoryTotal = 0;
    let bestProduct: Product | undefined;
    let bestStock = -1;
    let bestCategoryProduct: Product | undefined;
    let bestCategoryStock = -1;

    for (const p of state.products) {
      const qty = stockByProductId[p.id]?.currentStock ?? p.openingStock;
      if (p.category === productCategory) {
        categoryTotal += qty;
      }
      if (nameKey && p.name.toLowerCase() === nameKey) {
        productTotal += qty;
        if (p.category === productCategory && qty > bestCategoryStock) {
          bestCategoryStock = qty;
          bestCategoryProduct = p;
        }
        if (qty > bestStock) {
          bestStock = qty;
          bestProduct = p;
        }
      }
    }

    const cnStock = matchedCnProduct
      ? (stockByProductId[matchedCnProduct.id]?.currentStock ?? matchedCnProduct.openingStock)
      : undefined;

    return {
      productTotal,
      categoryTotal,
      bestProduct: bestCategoryProduct ?? bestProduct,
      cnStock,
    };
  }, [state.products, stockByProductId, productName, productCategory, matchedCnProduct]);

  const activeQtyNum = productName.trim() ? Math.max(0, Math.floor(Number(inlineQty) || 0)) : 0;
  const queuedDamageTotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.quantity, 0),
    [selectedItems],
  );
  const availableStock = matchedCnProduct
    ? (selectedProductStock.cnStock ?? 0)
    : productName.trim()
      ? selectedProductStock.productTotal
      : selectedProductStock.categoryTotal;
  const stockExceedWarning = useMemo(() => {
    const activeMatchedId = matchedCnProduct?.id ?? selectedProductStock.bestProduct?.id;
    const activeKey = activeMatchedId
      ? `id:${activeMatchedId}`
      : productName.trim()
        ? `name:${productName.trim().toLowerCase()}::${productCategory}`
        : null;

    if ((Boolean(matchedCnProduct) || productName.trim().length > 0) && activeQtyNum > 0) {
      const queuedForSame = selectedItems.reduce((sum, item) => {
        const itemKey = item.matchedProductId
          ? `id:${item.matchedProductId}`
          : `name:${item.name.toLowerCase()}::${item.category}`;
        return itemKey === activeKey ? sum + item.quantity : sum;
      }, 0);
      if (activeQtyNum + queuedForSame > availableStock) {
        return {
          requested: activeQtyNum + queuedForSame,
          available: availableStock,
        };
      }
    }

    const grouped = new Map<string, { requested: number; available: number }>();
    for (const item of selectedItems) {
      const key = item.matchedProductId
        ? `id:${item.matchedProductId}`
        : `name:${item.name.toLowerCase()}::${item.category}`;
      const existing = grouped.get(key);
      if (existing) {
        existing.requested += item.quantity;
      } else {
        let avail = 0;
        if (item.matchedProductId) {
          const prod = productsById[item.matchedProductId];
          avail = prod ? (stockByProductId[prod.id]?.currentStock ?? prod.openingStock) : 0;
        } else {
          for (const p of state.products) {
            if (p.name.toLowerCase() === item.name.toLowerCase()) {
              avail += stockByProductId[p.id]?.currentStock ?? p.openingStock;
            }
          }
        }
        grouped.set(key, { requested: item.quantity, available: avail });
      }
    }
    for (const entry of grouped.values()) {
      if (entry.requested > entry.available) {
        return entry;
      }
    }
    return null;
  }, [
    matchedCnProduct,
    selectedProductStock,
    productName,
    productCategory,
    activeQtyNum,
    availableStock,
    selectedItems,
    productsById,
    stockByProductId,
    state.products,
  ]);

  const handleCnNumberChange = (value: string) => {
    setCnNumber(value);
    const trimmed = value.trim().toLowerCase();
    if (trimmed) {
      const match = state.products.find((p) => p.code.toLowerCase() === trimmed);
      if (match) {
        setProductName(match.name);
        setProductCategory(match.category);
      }
    }
  };

  const selectGarmentOption = (option: GarmentOption) => {
    setProductName(option.name);
    setProductCategory(option.category);
    setNameDropdownOpen(false);
  };

  const filteredDamages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.damages]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((d) => {
        if (dateFilter && d.date !== dateFilter) return false;
        if (!q) return true;
        const prod = productsById[d.productId];
        return (
          d.reason.toLowerCase().includes(q) ||
          (prod?.name.toLowerCase().includes(q) ?? false) ||
          (prod?.code.toLowerCase().includes(q) ?? false) ||
          (prod?.category.toLowerCase().includes(q) ?? false)
        );
      });
  }, [state.damages, search, dateFilter, productsById]);

  const kpis = useMemo(() => {
    let totalUnits = 0;
    const productSet = new Set<string>();
    let latestDate: string | null = null;
    for (const d of filteredDamages) {
      totalUnits += d.quantity;
      productSet.add(d.productId);
      if (!latestDate || d.date > latestDate) latestDate = d.date;
    }
    return {
      totalEntries: filteredDamages.length,
      totalUnits,
      affectedProducts: productSet.size,
      latestDate,
    };
  }, [filteredDamages]);

  const dailyDamageTotals = useMemo(() => {
    const map = new Map<string, { date: string; entries: number; units: number }>();
    for (const d of state.damages) {
      const cur = map.get(d.date) ?? { date: d.date, entries: 0, units: 0 };
      cur.entries += 1;
      cur.units += d.quantity;
      map.set(d.date, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [state.damages]);

  const openModal = () => {
    setCnNumber('');
    setProductName('');
    setProductCategory('T-Shirt');
    setDamageDate(todayISO());
    setInlineQty('1');
    setSelectedItems([]);
    setDamageReason('');
    setNameDropdownOpen(false);
    setDialogOpen(true);
  };

  const handleQueueCurrentProduct = () => {
    const trimmedName = productName.trim();
    if (!trimmedName) {
      toast.error('Please select or type a Product Name before ticking.');
      return;
    }
    const parsedQty = Math.floor(Number(inlineQty) || 0);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      toast.error('Damaged / lost quantity must be greater than 0.');
      return;
    }
    const stampedCn = cnNumber.trim().toUpperCase();
    const targetProd = matchedCnProduct ?? selectedProductStock.bestProduct;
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
                quantity: item.quantity + parsedQty,
                category: productCategory,
                matchedProductId: targetProd?.id ?? item.matchedProductId,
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
          category: productCategory,
          quantity: parsedQty,
          matchedProductId: targetProd?.id,
        },
      ];
    });
    setProductName('');
    setInlineQty('1');
    setNameDropdownOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedReason = damageReason.trim();
    if (!trimmedReason) {
      toast.error('Please provide a reason for the damage or loss.');
      return;
    }

    const batch: Array<{
      cnNumber: string;
      name: string;
      category: ProductCategory;
      quantity: number;
      matchedProductId?: string | undefined;
    }> = [...selectedItems];

    const trimmedCn = cnNumber.trim().toUpperCase();
    const trimmedName = productName.trim();
    if (trimmedName) {
      const parsedQty = Math.floor(Number(inlineQty) || 0);
      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
        toast.error('Damaged / lost quantity must be greater than 0.');
        return;
      }
      const targetProd = matchedCnProduct ?? selectedProductStock.bestProduct;
      const existingIdx = batch.findIndex(
        (item) =>
          item.cnNumber.toUpperCase() === trimmedCn &&
          item.name.toLowerCase() === trimmedName.toLowerCase(),
      );
      const existingItem = existingIdx >= 0 ? batch[existingIdx] : undefined;
      if (existingItem) {
        batch[existingIdx] = {
          ...existingItem,
          quantity: existingItem.quantity + parsedQty,
        };
      } else {
        batch.push({
          cnNumber: trimmedCn,
          name: trimmedName,
          category: productCategory,
          quantity: parsedQty,
          matchedProductId: targetProd?.id,
        });
      }
    }

    if (batch.length === 0) {
      toast.error('Please select or enter at least one Product Name.');
      return;
    }

    const resolvedDate = damageDate || todayISO();
    const existingCodes = new Set(state.products.map((p) => p.code.toUpperCase()));
    const createdByKey = new Map<string, Product>();
    let seq = state.products.length + 1;

    const findBestProductByName = (
      name: string,
      category: ProductCategory,
    ): Product | undefined => {
      const nameKey = name.toLowerCase();
      let bestProduct: Product | undefined;
      let bestStock = -1;
      let bestCategoryProduct: Product | undefined;
      let bestCategoryStock = -1;

      for (const p of state.products) {
        if (p.name.toLowerCase() === nameKey) {
          const qty = stockByProductId[p.id]?.currentStock ?? p.openingStock;
          if (p.category === category && qty > bestCategoryStock) {
            bestCategoryStock = qty;
            bestCategoryProduct = p;
          }
          if (qty > bestStock) {
            bestStock = qty;
            bestProduct = p;
          }
        }
      }
      return bestCategoryProduct ?? bestProduct;
    };

    let totalUnitsRecorded = 0;
    let lastRecordedProd: Product | undefined;

    for (const item of batch) {
      let targetProduct: Product | undefined;
      if (item.cnNumber) {
        targetProduct = state.products.find(
          (p) => p.code.toUpperCase() === item.cnNumber.toUpperCase(),
        );
      }
      if (!targetProduct) {
        targetProduct = findBestProductByName(item.name, item.category);
      }
      if (!targetProduct) {
        const key = `${item.cnNumber.toUpperCase()}::${item.name.toLowerCase()}::${item.category}`;
        targetProduct = createdByKey.get(key);
        if (!targetProduct) {
          const matchedOption = ALL_GARMENT_OPTIONS.find(
            (opt) => opt.name.toLowerCase() === item.name.toLowerCase(),
          );
          const prefix = matchedOption?.codePrefix ?? 'DMG';
          let resolvedCode = item.cnNumber;
          if (!resolvedCode || existingCodes.has(resolvedCode.toUpperCase())) {
            let fallbackCode = `${prefix}-${String(seq).padStart(3, '0')}`;
            while (existingCodes.has(fallbackCode.toUpperCase())) {
              seq += 1;
              fallbackCode = `${prefix}-${String(seq).padStart(3, '0')}`;
            }
            resolvedCode = fallbackCode;
          }
          existingCodes.add(resolvedCode.toUpperCase());

          targetProduct = addProduct({
            date: resolvedDate,
            code: resolvedCode,
            name: item.name,
            category: item.category,
            unit: 'piece',
            openingStock: 0,
            lowStockLimit: 15,
          });
          createdByKey.set(key, targetProduct);
        }
      }

      addDamage({
        date: resolvedDate,
        productId: targetProduct.id,
        quantity: item.quantity,
        reason: trimmedReason,
      });
      totalUnitsRecorded += item.quantity;
      lastRecordedProd = targetProduct;
    }

    if (batch.length === 1 && lastRecordedProd) {
      toast.success(
        `Recorded ${totalUnitsRecorded} damaged/lost pcs of ${lastRecordedProd.code} (${lastRecordedProd.name})`,
      );
    } else {
      toast.success(
        `Recorded ${batch.length} damage entries (${totalUnitsRecorded.toLocaleString('en-IN')} pcs total)`,
      );
    }
    setDialogOpen(false);
  };

  const handleDelete = (entry: DamageEntry) => {
    deleteDamage(entry.id);
    toast.success('Removed damage log entry');
  };

  const exportDamagesPDF = (list: DamageEntry[], title: string, subtitle: string) => {
    const total = list.reduce((s, d) => s + d.quantity, 0);
    exportToPDF({
      company: state.company,
      title,
      subtitle,
      filename: `damaged-stock-${todayISO()}`,
      summary: [
        { label: 'Damage Entries', value: String(list.length) },
        { label: 'Total Damaged', value: `−${total.toLocaleString('en-IN')} pcs`, tone: 'danger' },
      ],
      headers: ['Date', 'CN Number', 'Product', 'Category', 'Qty Damaged', 'Reason'],
      rows: [
        ...list.map((d) => {
          const prod = productsById[d.productId];
          return [
            formatDate(d.date),
            prod?.code ?? '—',
            prod?.name ?? d.productId,
            prod?.category ?? '—',
            `−${d.quantity} pcs`,
            d.reason,
          ];
        }),
        ['TOTAL', `${list.length} entries`, '', '', `−${total} pcs`, ''],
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
            Damaged &amp; Loss
          </h1>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            Track damaged, defective, or lost garment pieces deducted directly from live stock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="date"
                aria-label="Filter damages by date"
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
              exportDamagesPDF(
                filteredDamages,
                'Damaged & Loss Report',
                dateFilter ? `Filtered date: ${formatDate(dateFilter)}` : 'All recorded damages',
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
              <Flame className="mr-1.5 h-4 w-4" />
              Record Damage / Loss
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Damage Entries
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-lg font-bold tabular-nums sm:text-2xl">
            {kpis.totalEntries}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Total Damaged
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-peach-soft text-peach">
              <Flame className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-lg font-bold tabular-nums text-peach sm:text-2xl">
            −{kpis.totalUnits.toLocaleString('en-IN')} pcs
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Affected Products
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-foreground">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 truncate text-lg font-bold tabular-nums sm:text-2xl">
            {kpis.affectedProducts}
          </p>
        </div>

        <div className="card-surface min-w-0 p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
              Latest Entry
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

      {/* Filters & Damage Log Table */}
      <div className="card-surface space-y-4 p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full lg:max-w-md lg:flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search CN number, product, category, or reason..."
              className="rounded-xl pl-9 text-xs sm:text-sm"
            />
          </div>
        </div>

        <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Date</TableHead>
                <TableHead>CN Number</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead className="text-right">Qty Damaged</TableHead>
                <TableHead>Reason</TableHead>
                {canEdit && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDamages.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={canEdit ? 7 : 6}
                    className="py-10 text-center text-muted-foreground"
                  >
                    No damaged stock entries match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredDamages.map((entry) => {
                  const product = productsById[entry.productId];
                  return (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        <DateWithTimeAgo date={entry.date} createdAt={entry.createdAt} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-semibold">
                        {product?.code ?? '—'}
                      </TableCell>
                      <TableCell className="min-w-[160px] text-sm font-medium">
                        {product?.name ?? entry.productId}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {product?.category ?? '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        <span className="inline-flex items-center rounded-full bg-peach-soft px-2.5 py-0.5 text-xs font-semibold text-peach">
                          −{entry.quantity} pcs
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[260px] text-xs text-muted-foreground">
                        {entry.reason}
                      </TableCell>
                      {canEdit && (
                        <TableCell className="whitespace-nowrap text-right">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                            title="Delete Damage Entry"
                            onClick={() => handleDelete(entry)}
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
            {filteredDamages.length > 0 && (
              <TableFooter>
                <TableRow>
                  <TableCell colSpan={4} className="text-xs font-semibold sm:text-sm">
                    Total Damaged ({filteredDamages.length} entr
                    {filteredDamages.length === 1 ? 'y' : 'ies'})
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right font-bold tabular-nums text-peach">
                    −{kpis.totalUnits.toLocaleString('en-IN')} pcs
                  </TableCell>
                  <TableCell colSpan={canEdit ? 2 : 1} />
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>
      </div>

      {/* Daily Damage Totals */}
      {dailyDamageTotals.length > 0 && (
        <div className="card-surface space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-xs font-semibold sm:text-sm">Daily Damage Totals</h2>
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
                  <TableHead className="text-right">Entries</TableHead>
                  <TableHead className="text-right">Total Damaged</TableHead>
                  <TableHead className="text-right">Export</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dailyDamageTotals.map((day) => {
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
                        {day.entries}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        <span className="inline-flex items-center rounded-full bg-peach-soft px-2.5 py-0.5 text-xs font-semibold text-peach">
                          −{day.units} pcs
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
                            const dayList = state.damages.filter((d) => d.date === day.date);
                            exportDamagesPDF(
                              dayList,
                              `Daily Damage Report — ${formatDate(day.date)}`,
                              `Damaged stock deducted on ${formatDate(day.date)}`,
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

      {/* Record Damage Dialog */}
      {/* Record Damage / Loss Modal */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto rounded-3xl border-border bg-card p-4 sm:max-w-2xl sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold sm:text-xl">
              Record Damage / Loss
            </DialogTitle>
            <DialogDescription className="sr-only">
              Log damaged or lost garment pieces deducted from current stock.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="dmg-cn">CN Number (Optional)</Label>
                <Input
                  id="dmg-cn"
                  list="dmg-cn-list"
                  value={cnNumber}
                  onChange={(e) => handleCnNumberChange(e.target.value)}
                  placeholder="Optional CN number..."
                  autoComplete="off"
                  className="rounded-xl font-mono uppercase"
                />
                <datalist id="dmg-cn-list">
                  {state.products.map((p) => (
                    <option key={p.id} value={p.code}>
                      {p.name} ({p.category})
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="dmg-product-name">Product Name *</Label>
                <div className="relative">
                  <Input
                    id="dmg-product-name"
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
                    className={`rounded-xl ${productName.trim() ? 'pr-36' : 'pr-9'}`}
                    required={selectedItems.length === 0}
                  />
                  {productName.trim() && (
                    <div className="absolute right-8 top-1/2 flex -translate-y-1/2 items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        step="1"
                        aria-label="Damaged product quantity"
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

                {selectedItems.length > 0 && (
                  <div className="mt-2 space-y-1.5 rounded-2xl border border-border bg-secondary/35 p-2.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
                      <span>Selected Products ({selectedItems.length})</span>
                      <span className="tabular-nums text-foreground">
                        Total: {queuedDamageTotal.toLocaleString('en-IN')} pcs
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedItems.map((item) => (
                        <div
                          key={`${item.cnNumber}::${item.name.toLowerCase()}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs shadow-2xs"
                        >
                          {item.cnNumber && (
                            <span className="font-mono text-[11px] font-semibold text-foreground">
                              {item.cnNumber}
                            </span>
                          )}
                          <span className="font-medium text-foreground">{item.name}</span>
                          <span className="rounded-full bg-lime-soft px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-foreground">
                            −{item.quantity} pcs
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${item.cnNumber ? `${item.cnNumber} ` : ''}${item.name}`}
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="dmg-date">Date *</Label>
                <Input
                  id="dmg-date"
                  type="date"
                  value={damageDate}
                  onChange={(e) => setDamageDate(e.target.value)}
                  className="rounded-xl"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dmg-type">Type *</Label>
                <select
                  id="dmg-type"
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
                <Label htmlFor="dmg-unit">Unit</Label>
                <Input
                  id="dmg-unit"
                  value="Piece (pcs)"
                  readOnly
                  className="rounded-xl bg-secondary/40 text-muted-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="dmg-qty">Stock *</Label>
                <div
                  id="dmg-qty"
                  className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-input bg-secondary/40 px-3 shadow-sm"
                >
                  <span className="truncate rounded-full bg-lime-soft px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                    {matchedCnProduct
                      ? `${matchedCnProduct.name} (${matchedCnProduct.category}): ${availableStock.toLocaleString('en-IN')} pcs`
                      : productName.trim()
                        ? `${productName.trim()} (${productCategory}): ${availableStock.toLocaleString('en-IN')} pcs`
                        : `${productCategory}: ${availableStock.toLocaleString('en-IN')} pcs`}
                  </span>
                  {selectedItems.length > 0 && (
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                      −{queuedDamageTotal.toLocaleString('en-IN')} pcs
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dmg-reason">Reason *</Label>
                <Input
                  id="dmg-reason"
                  value={damageReason}
                  onChange={(e) => setDamageReason(e.target.value)}
                  placeholder="Describe what caused the damage or loss..."
                  className="rounded-xl"
                  required
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {DAMAGE_REASON_PRESETS.map((preset) => {
                    const active = damageReason.trim() === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDamageReason(preset)}
                        className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-secondary/60 text-muted-foreground hover:bg-secondary hover:text-foreground'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {stockExceedWarning && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-peach-soft px-3.5 py-2.5 text-xs text-peach">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Damaged quantity exceeds current stock!</p>
                  <p className="opacity-90">
                    Entered {stockExceedWarning.requested} pcs, but only{' '}
                    {stockExceedWarning.available} pcs available in inventory. You can still
                    proceed if stock is being reconciled.
                  </p>
                </div>
              </div>
            )}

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
                {selectedItems.length + (productName.trim() ? 1 : 0) > 1
                  ? `Save ${selectedItems.length + (productName.trim() ? 1 : 0)} Damages`
                  : 'Save Damage / Loss'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
