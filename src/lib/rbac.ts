import type { PageId, Role } from '@/types/erp';

export interface RoleMeta {
  role: Role;
  label: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
}

// Owner (Admin) is the only role: full access to every section.
const OWNER_PAGES: PageId[] = [
  'dashboard',
  'notifications',
  'products',
  'stock',
  'damages',
  'sales',
  'offline_sales',
  'purchases',
  'returns',
  'exchanges',
  'reports',
  'settings',
];

const ROLE_META_MAP: Record<Role, RoleMeta> = {
  owner: {
    role: 'owner',
    label: 'Owner (Admin)',
    shortLabel: 'Owner',
    description: 'Full access to all inventory modules, stock adjustments, reports, and company settings.',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
};

export function getAllowedPages(_role?: Role): PageId[] {
  return [...OWNER_PAGES];
}

export function canAccessPage(_role: Role, page: PageId): boolean {
  return OWNER_PAGES.includes(page);
}

export function canMutate(_role: Role, _module: string): boolean {
  return true;
}

export function getRoleMeta(role: Role): RoleMeta {
  return ROLE_META_MAP[role];
}
