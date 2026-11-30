import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Download,
  Info,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useErp } from '@/store/erp-store';
import { exportToPDF, formatDate, todayISO } from '@/lib/format';
import { canMutate } from '@/lib/rbac';
import type { ReturnEntry } from '@/types/erp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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

export function ReturnsPage() {
  const { state, addReturn, deleteReturn } = useErp();
  const canEdit = canMutate(state.currentRole, 'returns');

  const [tab, setTab] = useState<'all' | 'sales_return' | 'purchase_return'>('all');
  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);

  // Dialog form state
  const [date, setDate] = useState(todayISO());
  const [type, setType] = useState<ReturnEntry['type']>('sales_return');
  const [originalRef, setOriginalRef] = useState('');
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (dialogOpen) {
      const firstSale = state.sales[0];
      setDate(todayISO());
      setType('sales_return');
      setOriginalRef(firstSale?.invoiceNo ?? '');
      setProductId(firstSale?.productId ?? state.products[0]?.id ?? '');
      setQuantity('1');
      setReason('');
    }
  }, [dialogOpen, state.products, state.sales]);

  const productById = useMemo(() => {
    const map: Record<string, (typeof state.products)[number]> = {};
    for (const p of state.products) map[p.id] = p;
    return map;
  }, [state.products]);

  const dailyReturnTotals = useMemo(() => {
    const byDate = new Map<
      string,
      { date: string; customerUnits: number; supplierUnits: number }
    >();
    for (const r of state.returns) {
      const existing = byDate.get(r.date) ?? {
        date: r.date,
        customerUnits: 0,
        supplierUnits: 0,
      };
      if (r.type === 'sales_return') {
        existing.customerUnits += r.quantity;
      } else {
        existing.supplierUnits += r.quantity;
      }
      byDate.set(r.date, existing);
    }
    return Array.from(byDate.values())
      .map((item) => ({
        ...item,
        netImpact: item.customerUnits - item.supplierUnits,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [state.returns]);

  const filteredReturns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...state.returns]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((r) => {
        if (dateFilter && r.date !== dateFilter) return false;
        if (tab !== 'all' && r.type !== tab) return false;
        if (!q) return true;
        const prod = productById[r.productId];
        return (
          r.originalRef.toLowerCase().includes(q) ||
          r.reason.toLowerCase().includes(q) ||
          (prod?.name.toLowerCase().includes(q) ?? false) ||
          (prod?.code.toLowerCase().includes(q) ?? false)
        );
      });
  }, [state.returns, tab, search, dateFilter, productById]);

  const filteredNetQty = useMemo(
    () =>
      filteredReturns.reduce(
        (sum, r) => sum + (r.type === 'sales_return' ? r.quantity : -r.quantity),
        0,
      ),
    [filteredReturns],
  );

  const kpis = useMemo(() => {
    let customerRetQty = 0;
    let supplierRetQty = 0;

    for (const r of state.returns) {
      if (r.type === 'sales_return') {
        customerRetQty += r.quantity;
      } else {
        supplierRetQty += r.quantity;
      }
    }

    return {
      customerRetQty,
      supplierRetQty,
      netStockImpact: customerRetQty - supplierRetQty,
    };
  }, [state.returns]);

  const handleSelectReference = (refValue: string) => {
    setOriginalRef(refValue);
    if (type === 'sales_return') {
      const sale = state.sales.find((s) => s.invoiceNo === refValue);
      if (sale) setProductId(sale.productId);
    } else {
      const pur = state.purchases.find((p) => p.billNo === refValue);
      if (pur) setProductId(pur.productId);
    }
  };

  const handleTypeChange = (nextType: ReturnEntry['type']) => {
    setType(nextType);
    if (nextType === 'sales_return') {
      const firstSale = state.sales[0];
      setOriginalRef(firstSale?.invoiceNo ?? '');
      if (firstSale) setProductId(firstSale.productId);
    } else {
      const firstPur = state.purchases[0];
      setOriginalRef(firstPur?.billNo ?? '');
      if (firstPur) setProductId(firstPur.productId);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qtyNum = Math.max(0, Number(quantity) || 0);

    if (!originalRef.trim()) {
      toast.error('Please enter or select the original reference number.');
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
    if (!reason.trim()) {
      toast.error('Please provide a reason for the return.');
      return;
    }

    addReturn({
      date,
      type,
      originalRef: originalRef.trim(),
      productId,
      quantity: qtyNum,
      reason: reason.trim(),
    });

    toast.success(
      type === 'sales_return'
        ? `Customer return recorded (+${qtyNum} pcs added back to stock)`
        : `Supplier return recorded (−${qtyNum} pcs deducted from stock)`,
    );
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
    let supQty = 0;
    for (const r of items) {
      if (r.type === 'sales_return') custQty += r.quantity;
      else supQty += r.quantity;
    }
    const netQty = custQty - supQty;
    const rows: (string | number)[][] = items.map((r) => {
      const prod = productById[r.productId];
      return [
        formatDate(r.date),
        r.type === 'sales_return' ? 'Customer Return' : 'Supplier Return',
        r.originalRef,
        prod ? `${prod.code} - ${prod.name}` : r.productId,
        prod ? `${prod.size} / ${prod.color}` : '',
        r.type === 'sales_return' ? `+${r.quantity} pcs` : `-${r.quantity} pcs`,
        r.reason,
      ];
    });
    if (items.length > 0) {
      rows.push([
        'TOTAL',
        `${items.length} return(s)`,
        '',
        '',
        '',
        `${netQty > 0 ? '+' : ''}${netQty} pcs`,
        `Cust +${custQty} / Sup -${supQty}`,
      ]);
    }

    exportToPDF({
      filename: opts.filename,
      title: opts.title,
      subtitle: opts.subtitle,
      headers: ['Date', 'Type', 'Original Ref', 'Product', 'Size / Color', 'Qty', 'Reason'],
      rows,
      company: state.company,
      summary: [
        { label: 'Customer Returns (+)', value: `+${custQty} pcs`, tone: 'success' },
        { label: 'Supplier Returns (−)', value: `-${supQty} pcs`, tone: 'danger' },
        {
          label: 'Net Stock Impact',
          value: `${netQty > 0 ? '+' : ''}${netQty} pcs`,
        },
      ],
      orientation: 'landscape',
    });
  };

  const handleExportPDF = () => {
    const scopeParts: string[] = [`${filteredReturns.length} return record(s)`];
    if (dateFilter) scopeParts.push(`Date: ${formatDate(dateFilter)}`);
    exportReturnsList(filteredReturns, {
      filename: `product-returns-${dateFilter || todayISO()}`,
      title: dateFilter
        ? `Product Returns — ${formatDate(dateFilter)}`
        : 'Product Returns Register',
      subtitle: `${scopeParts.join(' • ')} • Pure unit quantities`,
    });
    toast.success(`Opened Returns PDF (${filteredReturns.length} entries)`);
  };

  const handleExportDayPDF = (dayDate: string) => {
    const dayItems = state.returns.filter((r) => r.date === dayDate);
    exportReturnsList(dayItems, {
      filename: `returns-${dayDate}`,
      title: `Daily Product Returns Report — ${formatDate(dayDate)}`,
      subtitle: `${dayItems.length} return record(s) on ${formatDate(dayDate)} • Pure unit quantities`,
    });
    toast.success(`Opened Returns PDF for ${formatDate(dayDate)}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight">
            Product Returns
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Track customer returns (+stock) and supplier returns (−stock).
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
              Record Return
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="card-surface p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Customer Returns (+)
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
              Supplier Returns (−)
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-peach-soft text-peach">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate text-peach">
            −{kpis.supplierRetQty} pcs
          </p>
        </div>

        <div className="card-surface p-3.5 sm:p-5 col-span-2 md:col-span-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-medium text-muted-foreground truncate">
              Net Stock Impact
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <PackageCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-lg sm:text-2xl font-bold tabular-nums truncate">
            {kpis.netStockImpact > 0 ? `+${kpis.netStockImpact}` : kpis.netStockImpact} pcs
          </p>
        </div>
      </div>

      {/* Daily Returns Totals */}
      {dailyReturnTotals.length > 0 && (
        <div className="card-surface p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <h2 className="text-xs sm:text-sm font-semibold">Daily Returns Totals</h2>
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
                  <TableHead className="text-right">Customer Returns (+)</TableHead>
                  <TableHead className="text-right">Supplier Returns (−)</TableHead>
                  <TableHead className="text-right">Net Impact</TableHead>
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
                      <TableCell className="text-right whitespace-nowrap tabular-nums text-xs sm:text-sm text-peach font-medium">
                        {day.supplierUnits > 0 ? `−${day.supplierUnits} pcs` : '—'}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums font-semibold text-xs sm:text-sm">
                        {day.netImpact > 0 ? `+${day.netImpact}` : day.netImpact} pcs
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
          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as 'all' | 'sales_return' | 'purchase_return')}
            className="w-full lg:w-auto"
          >
            <TabsList className="w-full lg:w-auto overflow-x-auto flex-nowrap justify-start rounded-xl">
              <TabsTrigger value="all" className="rounded-lg text-xs shrink-0">
                All ({state.returns.length})
              </TabsTrigger>
              <TabsTrigger value="sales_return" className="rounded-lg text-xs shrink-0">
                Customer Returns ({state.returns.filter((r) => r.type === 'sales_return').length})
              </TabsTrigger>
              <TabsTrigger value="purchase_return" className="rounded-lg text-xs shrink-0">
                Supplier Returns (
                {state.returns.filter((r) => r.type === 'purchase_return').length})
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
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

            <div className="relative flex-1 sm:w-[220px] sm:flex-initial">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ref, SKU, or reason..."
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
                <TableHead>Original Ref</TableHead>
                <TableHead>Product (Size / Color)</TableHead>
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
                  const isCustomerReturn = ret.type === 'sales_return';
                  return (
                    <TableRow key={ret.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDate(ret.date)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            isCustomerReturn
                              ? 'bg-lime-soft text-success'
                              : 'bg-peach-soft text-peach'
                          }`}
                        >
                          {isCustomerReturn ? (
                            <ArrowDownLeft className="h-3 w-3" />
                          ) : (
                            <ArrowUpRight className="h-3 w-3" />
                          )}
                          {isCustomerReturn ? 'Customer Return' : 'Supplier Return'}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-semibold text-xs">
                        {ret.originalRef}
                      </TableCell>
                      <TableCell className="min-w-[180px]">
                        <div className="font-medium text-sm">
                          {product?.name ?? ret.productId}
                        </div>
                        {product && (
                          <div className="text-xs text-muted-foreground">
                            {product.code} • {product.size} / {product.color}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums font-semibold">
                        <span className={isCustomerReturn ? 'text-success' : 'text-peach'}>
                          {isCustomerReturn ? `+${ret.quantity}` : `−${ret.quantity}`} pcs
                        </span>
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
                    <span
                      className={
                        filteredNetQty > 0
                          ? 'text-success'
                          : filteredNetQty < 0
                            ? 'text-peach'
                            : 'text-foreground'
                      }
                    >
                      {filteredNetQty > 0 ? `+${filteredNetQty}` : filteredNetQty} pcs
                    </span>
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
        <DialogContent className="w-[calc(100vw-1.5rem)] sm:max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 rounded-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-lime text-foreground">
                <RotateCcw className="h-4 w-4" />
              </span>
              Record Product Return
            </DialogTitle>
            <DialogDescription>
              Log a customer return (+stock) or a supplier return (−stock).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-secondary p-1">
              <button
                type="button"
                onClick={() => handleTypeChange('sales_return')}
                className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                  type === 'sales_return'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Customer Return (+Stock)
              </button>
              <button
                type="button"
                onClick={() => handleTypeChange('purchase_return')}
                className={`rounded-lg py-2 text-xs font-semibold transition-all ${
                  type === 'purchase_return'
                    ? 'bg-lime text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Supplier Return (−Stock)
              </button>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl bg-secondary/70 px-3.5 py-2.5 text-xs text-muted-foreground border border-border/60">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-foreground" />
              <p>
                {type === 'sales_return' ? (
                  <>
                    <strong className="text-foreground">Customer Return:</strong> Adds returned
                    units back into live SKU inventory.
                  </>
                ) : (
                  <>
                    <strong className="text-foreground">Supplier Return:</strong> Deducts returned
                    units sent back to the supplier from live SKU inventory.
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ret-date">Date</Label>
                <Input
                  id="ret-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ret-ref-select">
                  Pick Existing {type === 'sales_return' ? 'Dispatch Ref' : 'Receipt Ref'}
                </Label>
                <Select value={originalRef} onValueChange={handleSelectReference}>
                  <SelectTrigger id="ret-ref-select">
                    <SelectValue
                      placeholder={
                        type === 'sales_return' ? 'Select dispatch...' : 'Select receipt...'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {type === 'sales_return'
                      ? state.sales.map((s) => (
                          <SelectItem key={s.id} value={s.invoiceNo}>
                            {s.invoiceNo} ({formatDate(s.date)} • {s.quantity} pcs)
                          </SelectItem>
                        ))
                      : state.purchases.map((p) => (
                          <SelectItem key={p.id} value={p.billNo}>
                            {p.billNo} ({formatDate(p.date)} • {p.quantity} pcs)
                          </SelectItem>
                        ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ret-ref-input">Original Ref</Label>
                <Input
                  id="ret-ref-input"
                  value={originalRef}
                  onChange={(e) => setOriginalRef(e.target.value)}
                  placeholder={type === 'sales_return' ? 'OUT-2026-001' : 'IN-2026-001'}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ret-qty">Quantity (pcs)</Label>
                <Input
                  id="ret-qty"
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
              <Label htmlFor="ret-product">Product SKU</Label>
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger id="ret-product">
                  <SelectValue placeholder="Select product SKU" />
                </SelectTrigger>
                <SelectContent>
                  {state.products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.name} ({p.size}, {p.color})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ret-reason">Reason</Label>
              <Input
                id="ret-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Size exchange, stitching defect, color mismatch..."
                required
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
                Save Return
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
