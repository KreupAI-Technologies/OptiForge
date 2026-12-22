export interface ItemGroup {
  categoryId?: string;
  id: string;
  groupCode: string;
  groupName: string;
  parentGroupId: string | null;
  parentGroupName?: string;
  level: number;
  category: 'raw_material' | 'semi_finished' | 'finished_goods' | 'consumables' | 'tools' | 'spare_parts';
  description: string;

  // Accounting Integration
  defaultPurchaseAccount?: string;
  defaultSalesAccount?: string;
  defaultInventoryAccount?: string;

  // Properties
  isAsset: boolean;
  isStockItem: boolean;
  allowNegativeStock: boolean;

  // Valuation
  valuationMethod: 'FIFO' | 'LIFO' | 'Weighted Average' | 'Standard Cost';

  // Attributes
  hasSerialNo: boolean;
  hasBatchNo: boolean;
  hasExpiryDate: boolean;
  shelfLife?: number; // in days

  // Manufacturing
  isManufactured: boolean;
  isPurchased: boolean;
  isSold: boolean;

  // Quality Control
  requiresQualityInspection: boolean;
  inspectionCriteria?: string[];

  // Tax
  defaultTaxCategory: string;
  hsnCode?: string;

  // Statistics
  totalItems: number;
  activeItems: number;

  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export function getChildGroups(rows: ItemGroup[], parentId: string): ItemGroup[] {
  return rows.filter(group => group.parentGroupId === parentId);
}

export function getItemGroupStats(rows: ItemGroup[]) {
  return {
    total: rows.length,
    active: rows.filter(g => g.isActive).length,
    rawMaterial: rows.filter(g => g.category === 'raw_material').length,
    semiFinished: rows.filter(g => g.category === 'semi_finished').length,
    finishedGoods: rows.filter(g => g.category === 'finished_goods').length,
    consumables: rows.filter(g => g.category === 'consumables').length,
    totalItems: rows.reduce((sum, g) => sum + (Number(g.totalItems) || 0), 0)
  };
}
