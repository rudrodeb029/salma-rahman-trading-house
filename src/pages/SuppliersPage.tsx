import { useMemo, useState } from 'react';
import {
  Building2,
  ClipboardList,
  Download,
  Edit3,
  Factory,
  History,
  PackagePlus,
  Plus,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { useErp } from '@/store/erp-store';
import { canMutate } from '@/lib/rbac';
import { exportToPDF, formatDate, todayISO } from '@/lib/format';
import type { Party, Product } from '@/types/erp';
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
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

type ActivityFilter = 'all' | 'active' | 'none';

interface SupplierFormState {
  code: string;
  name: string;
  shopName: string;
  mobile: string;
  address: string;
}

function nextSupplierCode(parties: Party[]): string {
  const nums = parties
    .filter((p) => p.type === 'supplier')
    .map((p) => {
      const m = p.code.match(/(\d+)$/);
      return m ? Number(m[1]) : 0;
    });
  const next = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
  return `SUP-${String(next).padStart(3, '0')}`;
}

export function SuppliersPage() {
  const { state, partyStatsById, addParty, updateParty } = useErp();
  const canEdit = canMutate(state.currentRole, 'suppliers');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ActivityFilter>('all');

  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Party | null>(null);
  const [partyForm, setPartyForm] = useState<SupplierFormState>({
    code: '',
    name: '',
    shopName: '',
    mobile: '',
    address: '',
  });

  const [historySupplier, setHistorySupplier] = useState<Party | null>(null);

  const suppliers = useMemo(
    () => state.parties.filter((p) => p.type === 'supplier'),
    [state.parties],
  );

  const kpis = useMemo(() => {
    let totalUnits = 0;
    let totalReceipts = 0;
    let activeSuppliers = 0;

    for (const s of suppliers) {
      const st = partyStatsById[s.id];
      if (!st) continue;
      totalUnits += st.totalUnits;
      totalReceipts += st.totalTransactions;
      if (st.totalTransactions > 0) activeSuppliers += 1;
    }

    return {
      count: suppliers.length,
      totalUnits,
      totalReceipts,
      activeSuppliers,
    };
  }, [suppliers, partyStatsById]);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return suppliers.filter((s) => {
      const st = partyStatsById[s.id];
      const txCount = st?.totalTransactions ?? 0;
      if (filter === 'active' && txCount <= 0) return false;
      if (filter === 'none' && txCount > 0) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.shopName.toLowerCase().includes(q) ||
        s.mobile.toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q)
      );
    });
  }, [suppliers, partyStatsById, search, filter]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of state.products) {
      map.set(p.id, p);
    }
    return map;
  }, [state.products]);

  const historyData = useMemo(() => {
    if (!historySupplier) return null;
    const stats = partyStatsById[historySupplier.id];
    const receipts = state.purchases
      .filter((p) => p.supplierId === historySupplier.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    return { stats, receipts };
  }, [historySupplier, partyStatsById, state.purchases]);

  const openAddModal = () => {
    setEditingSupplier(null);
    setPartyForm({
      code: nextSupplierCode(state.parties),
      name: '',
      shopName: '',
      mobile: '',
      address: '',
    });
    setPartyModalOpen(true);
  };

  const openEditModal = (supplier: Party) => {
    setEditingSupplier(supplier);
    setPartyForm({
      code: supplier.code,
      name: supplier.name,
      shopName: supplier.shopName,
      mobile: supplier.mobile,
      address: supplier.address,
    });
    setPartyModalOpen(true);
  };

  const handleSaveSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const code = partyForm.code.trim();
    const name = partyForm.name.trim();
    const shopName = partyForm.shopName.trim();
    const mobile = partyForm.mobile.trim();
    const address = partyForm.address.trim();

    if (!code || !name || !shopName) {
      toast.error('Please fill in Supplier ID, Name, and Shop/Factory Name.');
      return;
    }

    if (editingSupplier) {
      updateParty(editingSupplier.id, {
        code,
        name,
        shopName,
        mobile,
        address,
      });
      toast.success(`Updated supplier ${shopName}`);
    } else {
      addParty({
        type: 'supplier',
        code,
        name,
        shopName,
        mobile,
        address,
      });
      toast.success(`Added supplier ${shopName}`);
    }
    setPartyModalOpen(false);
  };

  const handleExportPDF = () => {
    const headers = [
      'ID',
      'Name',
      'Shop/Factory Name',
      'Mobile',
      'Address',
      'Receipts',
      'Total Qty In',
      'Last Receipt',
    ];
    const rows = filteredSuppliers.map((s) => {
      const st = partyStatsById[s.id];
      return [
        s.code,
        s.name,
        s.shopName,
        s.mobile,
        s.address,
        st?.totalTransactions ?? 0,
        `+${(st?.totalUnits ?? 0).toLocaleString()} pcs`,
        st?.lastActivityDate ? formatDate(st.lastActivityDate) : '—',
      ];
    });
    exportToPDF({
      filename: `suppliers-directory-${todayISO()}`,
      title: 'Suppliers & Unit Supply Directory',
      subtitle: `${rows.length} supplier account(s) • Pure stock quantities`,
      headers,
      rows,
      company: state.company,
      summary: [
        { label: 'Total Suppliers', value: String(kpis.count) },
        { label: 'Total Units Received', value: `+${kpis.totalUnits.toLocaleString()} pcs`, tone: 'success' },
        { label: 'Total Receipts', value: String(kpis.totalReceipts) },
        { label: 'Active Suppliers', value: String(kpis.activeSuppliers) },
      ],
      orientation: 'landscape',
    });
    toast.success(`Opened Suppliers PDF (${rows.length} suppliers)`);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight text-foreground">
            Suppliers
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Garment factories and wholesalers with total units supplied.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleExportPDF} className="rounded-xl text-xs sm:text-sm">
            <Download className="mr-1.5 h-4 w-4" />
            Export PDF
          </Button>
          {canEdit && (
            <Button onClick={openAddModal} className="rounded-xl text-xs sm:text-sm">
              <Plus className="mr-1.5 h-4 w-4" />
              Add Supplier
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Suppliers
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <Building2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate">
            {kpis.count}
          </div>
        </div>

        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Units Received
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <PackagePlus className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate text-success">
            +{kpis.totalUnits.toLocaleString()} pcs
          </div>
        </div>

        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Receipts
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <ClipboardList className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate">
            {kpis.totalReceipts.toLocaleString()}
          </div>
        </div>

        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Active Suppliers
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <Factory className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate">
            {kpis.activeSuppliers}
          </div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="card-surface p-3.5 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, name, factory, mobile, address..."
              className="rounded-xl pl-9 text-xs sm:text-sm"
            />
          </div>

          <div className="flex w-full sm:w-auto flex-wrap items-center gap-1 rounded-xl bg-secondary p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'none', label: 'No Receipts' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`flex-1 sm:flex-none cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === opt.id
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table className="text-xs sm:text-sm">
            <TableHeader>
              <TableRow>
                <TableHead>ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Shop/Factory Name</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Address</TableHead>
                <TableHead className="text-right">Receipts</TableHead>
                <TableHead className="text-right">Total Qty In</TableHead>
                <TableHead>Last Receipt</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredSuppliers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                    No suppliers match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredSuppliers.map((supplier) => {
                  const st = partyStatsById[supplier.id];
                  const receipts = st?.totalTransactions ?? 0;
                  const totalUnits = st?.totalUnits ?? 0;
                  const lastReceipt = st?.lastActivityDate ?? null;

                  return (
                    <TableRow key={supplier.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-medium text-muted-foreground">
                        {supplier.code}
                      </TableCell>
                      <TableCell className="font-medium whitespace-nowrap">
                        {supplier.name}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{supplier.shopName}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {supplier.mobile}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                        {supplier.address}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {receipts}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        <span className="inline-flex items-center rounded-full bg-lime-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                          +{totalUnits.toLocaleString()} pcs
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {lastReceipt ? formatDate(lastReceipt) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setHistorySupplier(supplier)}
                            className="h-8 rounded-lg px-2.5 text-xs"
                          >
                            <History className="mr-1 h-3.5 w-3.5" />
                            History
                          </Button>
                          {canEdit && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEditModal(supplier)}
                              className="h-8 w-8 rounded-lg"
                              title="Edit supplier"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Add / Edit Supplier Dialog */}
      <Dialog open={partyModalOpen} onOpenChange={setPartyModalOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6 sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
            </DialogTitle>
            <DialogDescription>
              {editingSupplier
                ? 'Update supplier factory or wholesaler details.'
                : 'Register a new garment factory or wholesale supplier.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSupplier} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sup-code">Supplier ID</Label>
                <Input
                  id="sup-code"
                  value={partyForm.code}
                  onChange={(e) => setPartyForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="SUP-005"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-mobile">Mobile</Label>
                <Input
                  id="sup-mobile"
                  value={partyForm.mobile}
                  onChange={(e) => setPartyForm((f) => ({ ...f, mobile: e.target.value }))}
                  placeholder="018XX-XXXXXX"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sup-name">Contact Name</Label>
                <Input
                  id="sup-name"
                  value={partyForm.name}
                  onChange={(e) => setPartyForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Haji Shamsul Haque"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sup-shop">Shop / Factory Name</Label>
                <Input
                  id="sup-shop"
                  value={partyForm.shopName}
                  onChange={(e) => setPartyForm((f) => ({ ...f, shopName: e.target.value }))}
                  placeholder="e.g. Narayanganj Knitwear Ltd"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sup-address">Address</Label>
              <Input
                id="sup-address"
                value={partyForm.address}
                onChange={(e) => setPartyForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Industrial Area / Market, City"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPartyModalOpen(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button type="submit" className="rounded-xl">
                {editingSupplier ? 'Save Changes' : 'Add Supplier'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Supplier Stock In History Dialog */}
      <Dialog
        open={Boolean(historySupplier)}
        onOpenChange={(open) => {
          if (!open) setHistorySupplier(null);
        }}
      >
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6 sm:max-w-3xl rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Supply History — {historySupplier?.shopName}
            </DialogTitle>
            <DialogDescription>
              {historySupplier?.code} • {historySupplier?.name} • {historySupplier?.mobile}
            </DialogDescription>
          </DialogHeader>

          {historySupplier && historyData && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-secondary/70 p-3">
                  <div className="text-xs text-muted-foreground">Receipts</div>
                  <div className="mt-1 font-semibold tabular-nums">
                    {historyData.stats?.totalTransactions ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-lime-soft/70 p-3">
                  <div className="text-xs text-muted-foreground">Total Qty In</div>
                  <div className="mt-1 font-semibold tabular-nums text-success">
                    +{(historyData.stats?.totalUnits ?? 0).toLocaleString()} pcs
                  </div>
                </div>
                <div className="rounded-xl bg-secondary/70 p-3">
                  <div className="text-xs text-muted-foreground">Last Receipt</div>
                  <div className="mt-1 font-semibold text-xs sm:text-sm">
                    {historyData.stats?.lastActivityDate
                      ? formatDate(historyData.stats.lastActivityDate)
                      : '—'}
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border">
                <Table className="text-xs sm:text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Ref</TableHead>
                      <TableHead>Product SKU</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead>Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyData.receipts.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                          No Stock In receipts recorded from this supplier yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      historyData.receipts.map((purchase) => {
                        const prod = productById.get(purchase.productId);
                        return (
                          <TableRow key={purchase.id}>
                            <TableCell className="whitespace-nowrap text-xs">
                              {formatDate(purchase.date)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-xs">
                              {purchase.billNo}
                            </TableCell>
                            <TableCell className="text-xs">
                              {prod ? (
                                <span>
                                  <span className="font-mono text-muted-foreground">{prod.code}</span>{' '}
                                  — {prod.name} ({prod.size}, {prod.color})
                                </span>
                              ) : (
                                purchase.productId
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums text-success">
                              +{purchase.quantity.toLocaleString()} pcs
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {purchase.note || '—'}
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
