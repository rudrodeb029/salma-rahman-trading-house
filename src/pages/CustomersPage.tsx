import { useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  History,
  PackageCheck,
  Plus,
  Search,
  Truck,
  UserCheck,
  Users,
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

interface CustomerFormState {
  code: string;
  name: string;
  shopName: string;
  mobile: string;
  address: string;
}

function nextCustomerCode(parties: Party[]): string {
  const nums = parties
    .filter((p) => p.type === 'customer')
    .map((p) => {
      const m = p.code.match(/(\d+)$/);
      return m ? Number(m[1]) : 0;
    });
  const next = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
  return `CUST-${String(next).padStart(3, '0')}`;
}

export function CustomersPage() {
  const { state, partyStatsById, addParty, updateParty } = useErp();
  const canEdit = canMutate(state.currentRole, 'customers');

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ActivityFilter>('all');

  // Add / Edit Dialog state
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Party | null>(null);
  const [partyForm, setPartyForm] = useState<CustomerFormState>({
    code: '',
    name: '',
    shopName: '',
    mobile: '',
    address: '',
  });

  // Dispatch History Dialog state
  const [historyCustomer, setHistoryCustomer] = useState<Party | null>(null);

  const customers = useMemo(
    () => state.parties.filter((p) => p.type === 'customer'),
    [state.parties],
  );

  const kpis = useMemo(() => {
    let totalUnits = 0;
    let totalDispatches = 0;
    let activeBuyers = 0;

    for (const c of customers) {
      const st = partyStatsById[c.id];
      if (!st) continue;
      totalUnits += st.totalUnits;
      totalDispatches += st.totalTransactions;
      if (st.totalTransactions > 0) activeBuyers += 1;
    }

    return {
      count: customers.length,
      totalUnits,
      totalDispatches,
      activeBuyers,
    };
  }, [customers, partyStatsById]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const st = partyStatsById[c.id];
      const txCount = st?.totalTransactions ?? 0;
      if (filter === 'active' && txCount <= 0) return false;
      if (filter === 'none' && txCount > 0) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.shopName.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [customers, partyStatsById, search, filter]);

  const productById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of state.products) {
      map.set(p.id, p);
    }
    return map;
  }, [state.products]);

  const historyData = useMemo(() => {
    if (!historyCustomer) return null;
    const stats = partyStatsById[historyCustomer.id];
    const dispatches = state.sales
      .filter((s) => s.customerId === historyCustomer.id)
      .sort((a, b) => b.date.localeCompare(a.date));

    return { stats, dispatches };
  }, [historyCustomer, partyStatsById, state.sales]);

  const openAddModal = () => {
    setEditingCustomer(null);
    setPartyForm({
      code: nextCustomerCode(state.parties),
      name: '',
      shopName: '',
      mobile: '',
      address: '',
    });
    setPartyModalOpen(true);
  };

  const openEditModal = (customer: Party) => {
    setEditingCustomer(customer);
    setPartyForm({
      code: customer.code,
      name: customer.name,
      shopName: customer.shopName,
      mobile: customer.mobile,
      address: customer.address,
    });
    setPartyModalOpen(true);
  };

  const handleSaveCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const code = partyForm.code.trim();
    const name = partyForm.name.trim();
    const shopName = partyForm.shopName.trim();
    const mobile = partyForm.mobile.trim();
    const address = partyForm.address.trim();

    if (!code || !name || !shopName) {
      toast.error('Please fill in Customer ID, Name, and Shop Name.');
      return;
    }

    if (editingCustomer) {
      updateParty(editingCustomer.id, {
        code,
        name,
        shopName,
        mobile,
        address,
      });
      toast.success(`Updated customer ${shopName}`);
    } else {
      addParty({
        type: 'customer',
        code,
        name,
        shopName,
        mobile,
        address,
      });
      toast.success(`Added customer ${shopName}`);
    }
    setPartyModalOpen(false);
  };

  const handleExportPDF = () => {
    const headers = [
      'ID',
      'Name',
      'Shop Name',
      'Mobile',
      'Address',
      'Dispatches',
      'Total Qty Out',
      'Last Dispatch',
    ];
    const rows = filteredCustomers.map((c) => {
      const st = partyStatsById[c.id];
      return [
        c.code,
        c.name,
        c.shopName,
        c.mobile,
        c.address,
        st?.totalTransactions ?? 0,
        `${(st?.totalUnits ?? 0).toLocaleString()} pcs`,
        st?.lastActivityDate ? formatDate(st.lastActivityDate) : '—',
      ];
    });
    exportToPDF({
      filename: `customers-directory-${todayISO()}`,
      title: 'Customers & Unit Delivery Directory',
      subtitle: `${rows.length} customer account(s) • Pure stock quantities`,
      headers,
      rows,
      company: state.company,
      summary: [
        { label: 'Total Customers', value: String(kpis.count) },
        { label: 'Total Units Delivered', value: `${kpis.totalUnits.toLocaleString()} pcs` },
        { label: 'Total Dispatches', value: String(kpis.totalDispatches) },
        { label: 'Active Buyers', value: String(kpis.activeBuyers), tone: 'success' },
      ],
      orientation: 'landscape',
    });
    toast.success(`Opened Customers PDF (${rows.length} buyers)`);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-semibold tracking-tight text-foreground">
            Customers
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Wholesale &amp; retail buyers with total garment units delivered.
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
              Add Customer
            </Button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Customers
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate">
            {kpis.count}
          </div>
        </div>

        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Units Delivered
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground">
              <PackageCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate">
            {kpis.totalUnits.toLocaleString()} pcs
          </div>
        </div>

        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Total Dispatches
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <Truck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate text-success">
            {kpis.totalDispatches.toLocaleString()}
          </div>
        </div>

        <div className="card-surface p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Active Buyers
            </span>
            <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-lime-soft text-success">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2.5 sm:mt-3 text-lg sm:text-2xl font-bold tracking-tight tabular-nums truncate">
            {kpis.activeBuyers}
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
              placeholder="Search ID, name, shop, mobile, address..."
              className="rounded-xl pl-9 text-xs sm:text-sm"
            />
          </div>

          <div className="flex w-full sm:w-auto flex-wrap items-center gap-1 rounded-xl bg-secondary p-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'none', label: 'No Dispatches' },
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
                <TableHead>Shop Name</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Address</TableHead>
                <TableHead className="text-right">Dispatches</TableHead>
                <TableHead className="text-right">Total Qty Out</TableHead>
                <TableHead>Last Dispatch</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCustomers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                    No customers match the current filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredCustomers.map((customer) => {
                  const st = partyStatsById[customer.id];
                  const dispatches = st?.totalTransactions ?? 0;
                  const totalUnits = st?.totalUnits ?? 0;
                  const lastDispatch = st?.lastActivityDate ?? null;

                  return (
                    <TableRow key={customer.id}>
                      <TableCell className="whitespace-nowrap font-mono text-xs font-medium text-muted-foreground">
                        {customer.code}
                      </TableCell>
                      <TableCell className="font-medium whitespace-nowrap">
                        {customer.name}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">{customer.shopName}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {customer.mobile}
                      </TableCell>
                      <TableCell className="max-w-[200px] truncate text-xs text-muted-foreground">
                        {customer.address}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        {dispatches}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">
                        <span className="inline-flex items-center rounded-full bg-lime-soft px-2.5 py-0.5 text-xs font-semibold text-success">
                          {totalUnits.toLocaleString()} pcs
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {lastDispatch ? formatDate(lastDispatch) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setHistoryCustomer(customer)}
                            className="h-8 rounded-lg px-2.5 text-xs"
                          >
                            <History className="mr-1 h-3.5 w-3.5" />
                            History
                          </Button>
                          {canEdit && (
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEditModal(customer)}
                              className="h-8 w-8 rounded-lg"
                              title="Edit customer"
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

      {/* Add / Edit Customer Dialog */}
      <Dialog open={partyModalOpen} onOpenChange={setPartyModalOpen}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6 sm:max-w-lg rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingCustomer ? 'Edit Customer' : 'Add New Customer'}
            </DialogTitle>
            <DialogDescription>
              {editingCustomer
                ? 'Update customer contact and shop details.'
                : 'Register a new wholesale or retail buyer.'}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCustomer} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cust-code">Customer ID</Label>
                <Input
                  id="cust-code"
                  value={partyForm.code}
                  onChange={(e) => setPartyForm((f) => ({ ...f, code: e.target.value }))}
                  placeholder="CUST-007"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-mobile">Mobile</Label>
                <Input
                  id="cust-mobile"
                  value={partyForm.mobile}
                  onChange={(e) => setPartyForm((f) => ({ ...f, mobile: e.target.value }))}
                  placeholder="017XX-XXXXXX"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cust-name">Contact Name</Label>
                <Input
                  id="cust-name"
                  value={partyForm.name}
                  onChange={(e) => setPartyForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. Md. Rafiqul Islam"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cust-shop">Shop Name</Label>
                <Input
                  id="cust-shop"
                  value={partyForm.shopName}
                  onChange={(e) => setPartyForm((f) => ({ ...f, shopName: e.target.value }))}
                  placeholder="e.g. Dhaka Fashion Point"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-address">Address</Label>
              <Input
                id="cust-address"
                value={partyForm.address}
                onChange={(e) => setPartyForm((f) => ({ ...f, address: e.target.value }))}
                placeholder="Market / Road, City"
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
                {editingCustomer ? 'Save Changes' : 'Add Customer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer Stock Out History Dialog */}
      <Dialog
        open={Boolean(historyCustomer)}
        onOpenChange={(open) => {
          if (!open) setHistoryCustomer(null);
        }}
      >
        <DialogContent className="w-[calc(100vw-1.5rem)] max-h-[90vh] overflow-y-auto p-4 sm:p-6 sm:max-w-3xl rounded-2xl">
          <DialogHeader>
            <DialogTitle>
              Dispatch History — {historyCustomer?.shopName}
            </DialogTitle>
            <DialogDescription>
              {historyCustomer?.code} • {historyCustomer?.name} • {historyCustomer?.mobile}
            </DialogDescription>
          </DialogHeader>

          {historyCustomer && historyData && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-secondary/70 p-3">
                  <div className="text-xs text-muted-foreground">Dispatches</div>
                  <div className="mt-1 font-semibold tabular-nums">
                    {historyData.stats?.totalTransactions ?? 0}
                  </div>
                </div>
                <div className="rounded-xl bg-lime-soft/70 p-3">
                  <div className="text-xs text-muted-foreground">Total Qty Out</div>
                  <div className="mt-1 font-semibold tabular-nums text-success">
                    {(historyData.stats?.totalUnits ?? 0).toLocaleString()} pcs
                  </div>
                </div>
                <div className="rounded-xl bg-secondary/70 p-3">
                  <div className="text-xs text-muted-foreground">Last Dispatch</div>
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
                      <TableHead>Salesperson</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyData.dispatches.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                          No Stock Out dispatches recorded for this customer yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      historyData.dispatches.map((sale) => {
                        const prod = productById.get(sale.productId);
                        return (
                          <TableRow key={sale.id}>
                            <TableCell className="whitespace-nowrap text-xs">
                              {formatDate(sale.date)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-mono text-xs">
                              {sale.invoiceNo}
                            </TableCell>
                            <TableCell className="text-xs">
                              {prod ? (
                                <span>
                                  <span className="font-mono text-muted-foreground">{prod.code}</span>{' '}
                                  — {prod.name} ({prod.size}, {prod.color})
                                </span>
                              ) : (
                                sale.productId
                              )}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                              {sale.quantity.toLocaleString()} pcs
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {sale.salesperson}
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
