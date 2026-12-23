import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Bell,
  Boxes,
  FileBarChart,
  Flame,
  LayoutGrid,
  Package,
  Plus,
  Settings,
  Store,
  Undo2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { canAccessPage, canMutate } from "@/lib/rbac";
import { useErp } from "@/store/erp-store";
import type { PageId } from "@/types/erp";

const PAGE_ITEMS: Array<{ id: PageId; label: string; group: string; icon: LucideIcon }> = [
  { id: "dashboard", label: "Dashboard", group: "Workspace", icon: LayoutGrid },
  { id: "notifications", label: "Notifications", group: "Workspace", icon: Bell },
  { id: "products", label: "Products", group: "Inventory", icon: Package },
  { id: "stock", label: "Stock", group: "Inventory", icon: Boxes },
  { id: "damages", label: "Damaged", group: "Inventory", icon: Flame },
  { id: "purchases", label: "Stock In", group: "Stock Movement", icon: ArrowDownToLine },
  { id: "sales", label: "Stock Out", group: "Stock Movement", icon: ArrowUpFromLine },
  { id: "offline_sales", label: "Offline Sales", group: "Stock Movement", icon: Store },
  { id: "returns", label: "Returns", group: "Stock Movement", icon: Undo2 },
  { id: "exchanges", label: "Exchanges", group: "Stock Movement", icon: ArrowLeftRight },
  { id: "reports", label: "Reports", group: "Insights", icon: FileBarChart },
  { id: "settings", label: "Settings", group: "System", icon: Settings },
];

export function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
  onNewSale,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onNavigate: (page: PageId) => void;
  onNewSale: () => void;
}) {
  const { state, stockByProductId } = useErp();
  const role = state.currentRole;

  const allowedPages = PAGE_ITEMS.filter((p) => canAccessPage(role, p.id));

  const runAndClose = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-lg overflow-hidden rounded-2xl p-0">
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <Command className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-4 [&_[cmdk-input-wrapper]_svg]:w-4 [&_[cmdk-input]]:h-11 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5 [&_[cmdk-item]_svg]:h-4 [&_[cmdk-item]_svg]:w-4">
          <CommandInput placeholder="Search pages or products (CN number, name)..." />
          <CommandList className="max-h-[65vh] sm:max-h-[420px]">
            <CommandEmpty>No matching pages or products found.</CommandEmpty>

            <CommandGroup heading="Quick Actions">
              {canMutate(role, "sales") && (
                <CommandItem
                  value="action record stock out dispatch"
                  onSelect={() => runAndClose(onNewSale)}
                >
                  <Plus className="size-4 text-primary" />
                  <span className="flex-1 font-medium">Record Stock Out</span>
                  <span className="rounded-md bg-lime-soft px-1.5 py-0.5 text-[10px] font-medium text-foreground">
                    Quick Action
                  </span>
                </CommandItem>
              )}
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Pages">
              {allowedPages.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`page ${item.label} ${item.group} ${item.id}`}
                  onSelect={() => runAndClose(() => onNavigate(item.id))}
                >
                  <item.icon className="size-4 text-muted-foreground" />
                  <span className="flex-1">{item.label}</span>
                  <span className="text-xs text-muted-foreground">{item.group}</span>
                </CommandItem>
              ))}
            </CommandGroup>

            {canAccessPage(role, "products") && state.products.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Products">
                  {state.products.map((prod) => {
                    const stock = stockByProductId[prod.id];
                    const qty = stock?.currentStock ?? 0;
                    return (
                      <CommandItem
                        key={prod.id}
                        value={`product ${prod.code} ${prod.name} ${prod.category}`}
                        onSelect={() => runAndClose(() => onNavigate("products"))}
                      >
                        <Package className="size-4 text-muted-foreground" />
                        <div className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-sm font-medium">{prod.name}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {prod.code} Â· {prod.category}
                          </span>
                        </div>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-xs font-medium tabular-nums ${
                            stock?.isOutOfStock
                              ? "bg-destructive/15 text-destructive"
                              : stock?.isLowStock
                                ? "bg-peach-soft text-peach"
                                : "bg-lime-soft text-foreground"
                          }`}
                        >
                          {qty} pcs
                        </span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
