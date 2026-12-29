export type Role = 'owner';

export type PageId =
  | 'dashboard'
  | 'notifications'
  | 'products'
  | 'stock'
  | 'damages'
  | 'sales'
  | 'offline_sales'
  | 'purchases'
  | 'returns'
  | 'exchanges'
  | 'reports'
  | 'settings';

export type ProductCategory = 'Shirt' | 'Pant' | 'T-Shirt';

export type BookingStatus = 'due' | 'paid';

export type ProductUnit = 'piece' | 'dozen' | (string & {});

export const COURIER_PRESETS = [
  'Sundarban',
  'Jononi',
  'AJR',
] as const;

export interface CompanySetup {
  name: string;
  tagline: string;
  logoText: string;
  logoDataUrl?: string | undefined;
  address: string;
  phone: string;
}

export interface Product {
  id: string;
  date?: string | undefined;
  createdAt?: string | undefined;
  bookingDate?: string | undefined;
  bookingStatus?: BookingStatus | undefined;
  code: string;
  name: string;
  category: ProductCategory;
  brand?: string | undefined;
  size?: string | undefined;
  color?: string | undefined;
  unit: ProductUnit;
  lowStockLimit: number;
  openingStock: number;
}

/** Stock In (received from supplier) */
export interface Purchase {
  id: string;
  date: string;
  createdAt?: string | undefined;
  bookingDate?: string | undefined;
  billNo: string;
  supplierId: string;
  productId: string;
  quantity: number;
  note?: string | undefined;
}

/** Stock Out (dispatched / sold to customer) */
export interface Sale {
  id: string;
  date: string;
  createdAt?: string | undefined;
  invoiceNo: string;
  customerId: string;
  productId: string;
  quantity: number;
  salesperson: string;
  courier?: string | undefined;
  trackingNo?: string | undefined;
  note?: string | undefined;
}

export interface ReturnEntry {
  id: string;
  date: string;
  createdAt?: string | undefined;
  type: 'sales_return' | 'purchase_return';
  originalRef: string;
  productId: string;
  quantity: number;
  reason: string;
}

export interface DamageEntry {
  id: string;
  date: string;
  createdAt?: string | undefined;
  productId: string;
  quantity: number;
  reason: string;
}

export interface Party {
  id: string;
  type: 'customer' | 'supplier';
  code: string;
  name: string;
  shopName: string;
  mobile: string;
  address: string;
}

export type OfflineSaleRecipientType = 'staff' | 'staff_reference';

export interface OfflineSale {
  id: string;
  date: string;
  createdAt?: string | undefined;
  refNo: string;
  recipientType: OfflineSaleRecipientType;
  staffName: string;
  referenceName?: string | undefined;
  productId?: string | undefined;
  productName: string;
  category: ProductCategory;
  quantity: number;
  amount?: number | undefined;
  note?: string | undefined;
}

export interface ErpState {
  company: CompanySetup;
  currentRole: Role;
  products: Product[];
  purchases: Purchase[];
  sales: Sale[];
  offlineSales: OfflineSale[];
  returns: ReturnEntry[];
  damages: DamageEntry[];
  parties: Party[];
  readNotificationIds: string[];
}

export interface DateFilter {
  from?: string | undefined;
  to?: string | undefined;
}

export interface ProductStockSummary {
  productId: string;
  opening: number;
  purchased: number;
  sold: number;
  salesReturned: number;
  purchaseReturned: number;
  damaged: number;
  currentStock: number;
  isLowStock: boolean;
  isOutOfStock: boolean;
}

export interface StockTotals {
  totalSkus: number;
  opening: number;
  stockIn: number;
  stockOut: number;
  customerReturns: number;
  supplierReturns: number;
  netReturns: number;
  damaged: number;
  currentStock: number;
  lowStockCount: number;
  outOfStockCount: number;
}

export interface StockPeriodSummary {
  stockIn: number;
  stockOut: number;
  customerReturns: number;
  supplierReturns: number;
  damaged: number;
  netMovement: number;
}

export interface PartyStockSummary {
  partyId: string;
  totalTransactions: number;
  totalUnits: number;
  lastActivityDate: string | null;
}

export interface BestMovingProduct {
  productId: string;
  code: string;
  name: string;
  category: ProductCategory;
  size?: string | undefined;
  color?: string | undefined;
  unitsOut: number;
  unitsReturned: number;
  netUnitsOut: number;
}

export interface CourierSummaryItem {
  courier: string;
  dispatchCount: number;
  totalUnits: number;
  lastDispatchDate: string | null;
}

export interface CourierDateBreakdown {
  date: string;
  courier: string;
  dispatchCount: number;
  totalUnits: number;
  products: string[];
}

export interface CourierSummaryResult {
  byCourier: CourierSummaryItem[];
  byDateAndCourier: CourierDateBreakdown[];
  totalDispatchedUnits: number;
  totalDispatches: number;
}

export interface DailySectionTotals {
  date: string;
  stockInCount: number;
  stockInUnits: number;
  stockOutCount: number;
  stockOutUnits: number;
  customerReturnsCount: number;
  customerReturnsUnits: number;
  supplierReturnsCount: number;
  supplierReturnsUnits: number;
  damagedCount: number;
  damagedUnits: number;
  netMovement: number;
  closingStockOnDate: number;
}

export type AlertSeverity = 'critical' | 'warning' | 'info';

export type AlertCategory = 'low_stock' | 'out_of_stock' | 'high_damage';

export interface AlertItem {
  id: string;
  category: AlertCategory;
  severity: AlertSeverity;
  title: string;
  description: string;
  targetPage: PageId;
  entityId?: string | undefined;
  read: boolean;
}
