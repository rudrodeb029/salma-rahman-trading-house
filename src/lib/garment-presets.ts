import type { ProductCategory, ProductUnit } from '@/types/erp';

export const PRODUCT_CATEGORIES: ProductCategory[] = ['T-Shirt', 'Shirt', 'Pant'];

export const UNIT_PRESETS: Array<{ value: ProductUnit; label: string }> = [
  { value: 'piece', label: 'Piece (pcs)' },
];

export function formatUnitDisplay(): string {
  return 'Piece (pcs)';
}

export function normalizeUnitInput(): ProductUnit {
  return 'piece';
}

export interface ProductPresetSubType {
  name: string;
  codePrefix: string;
}

export interface ProductPreset {
  name: string;
  category: ProductCategory;
  codePrefix: string;
  subTypes?: ProductPresetSubType[];
}

export const GARMENT_PRESETS: ProductPreset[] = [
  { name: 'T-Shirt', category: 'T-Shirt', codePrefix: 'TS' },
  { name: 'Export Pant', category: 'Pant', codePrefix: 'EP' },
  { name: 'Local Pant', category: 'Pant', codePrefix: 'LP' },
  { name: 'Shirt', category: 'Shirt', codePrefix: 'SH' },
  { name: 'Polo', category: 'T-Shirt', codePrefix: 'PL' },
  { name: 'Brand Pant', category: 'Pant', codePrefix: 'BP' },
  { name: 'Drop Shoulder T-Shirt', category: 'T-Shirt', codePrefix: 'DS' },
  {
    name: 'Denim Pant',
    category: 'Pant',
    codePrefix: 'DP',
    subTypes: [
      { name: 'Denim Pant', codePrefix: 'DP' },
      { name: 'Premium Denim Pant', codePrefix: 'PDP' },
      { name: 'Sarikapor Pant', codePrefix: 'SP' },
    ],
  },
];

export interface GarmentOption {
  name: string;
  category: ProductCategory;
  codePrefix: string;
  parentGroup?: string;
}

export const ALL_GARMENT_OPTIONS: GarmentOption[] = GARMENT_PRESETS.flatMap((preset) =>
  preset.subTypes
    ? preset.subTypes.map((sub) => ({
        name: sub.name,
        category: preset.category,
        codePrefix: sub.codePrefix,
        parentGroup: preset.name,
      }))
    : [
        {
          name: preset.name,
          category: preset.category,
          codePrefix: preset.codePrefix,
        },
      ],
);
