import type { PageId, Role } from '@/types/erp';

export interface RoleMeta {
  role: Role;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
}

const OWNER_PAGES: PageId[] = [
  'dashboard',
  'notifications',
  'products',
  'stock',
  'sales',
  'purchases',
  'returns',
  'customers',
  'suppliers',
  'reports',
  'settings',
];

const MANAGER_PAGES: PageId[] = [
  'dashboard',
  'notifications',
  'products',
  'stock',
  'sales',
  'purchases',
  'returns',
  'customers',
  'suppliers',
  'reports',
];

const SALESPERSON_PAGES: PageId[] = [
  'dashboard',
  'notifications',
  'products',
  'stock',
  'sales',
];

const ROLE_PAGES: Record<Role, PageId[]> = {
  owner: OWNER_PAGES,
  manager: MANAGER_PAGES,
  salesperson: SALESPERSON_PAGES,
};

const MANAGER_MUTABLE_MODULES = new Set<string>([
  'products',
  'stock',
  'sales',
  'purchases',
  'returns',
  'damages',
  'customers',
  'suppliers',
  'notifications',
]);

const SALESPERSON_MUTABLE_MODULES = new Set<string>(['sales', 'notifications']);

const ROLE_META_MAP: Record<Role, RoleMeta> = {
  owner: {
    role: 'owner',
    label: 'Owner (Admin)',
    shortLabel: 'Owner',
    description: 'Full access to all inventory modules, stock adjustments, reports, and company settings.',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  manager: {
    role: 'manager',
    label: 'Branch Manager',
    shortLabel: 'Manager',
    description: 'Manages products, stock in/out, returns, damages, customers, suppliers, and inventory reports.',
    badgeColor: 'bg-blue-100 text-blue-800 border-blue-200',
  },
  salesperson: {
    role: 'salesperson',
    label: 'Staff / Salesperson',
    shortLabel: 'Staff',
    description: 'Records Stock Out dispatches and views live stock levels and product catalog (read-only).',
    badgeColor: 'bg-amber-100 text-amber-800 border-amber-200',
  },
};

export function getAllowedPages(role: Role): PageId[] {
  return [...ROLE_PAGES[role]];
}

export function canAccessPage(role: Role, page: PageId): boolean {
  return ROLE_PAGES[role].includes(page);
}

export function canMutate(role: Role, module: string): boolean {
  if (role === 'owner') return true;
  if (role === 'manager') return MANAGER_MUTABLE_MODULES.has(module);
  if (role === 'salesperson') return SALESPERSON_MUTABLE_MODULES.has(module);
  return false;
}

export function getRoleMeta(role: Role): RoleMeta {
  return ROLE_META_MAP[role];
}
