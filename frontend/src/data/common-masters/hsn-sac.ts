export interface HSNSAC {
  id: string;
  code: string;
  codeType: 'HSN' | 'SAC';
  description: string;
  category: string;

  // Tax Rates (GST)
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
  cessRate?: number;
  totalGST: number;

  // Applicability
  applicableFor: 'goods' | 'services';
  itemGroup?: string;
  isExempted?: boolean;
  isNilRated?: boolean;
  isReverseCharge?: boolean;

  // Usage
  itemsCount: number;
  transactionsCount: number;
  totalTaxableAmount: number;
  totalTaxCollected: number;
  lastUsedDate: string;

  isActive: boolean;
  createdBy: string;
  createdDate: string; currency?: string;
}

export function getHSNSACStats(rows: HSNSAC[]) {
  const activeRecords = rows.filter(h => h.isActive);

  return {
    total: rows.length,
    active: activeRecords.length,
    hsnCount: activeRecords.filter(h => h.codeType === 'HSN').length,
    sacCount: activeRecords.filter(h => h.codeType === 'SAC').length,
    totalItems: activeRecords.reduce((sum, h) => sum + (Number(h.itemsCount) || 0), 0),
    totalTransactions: activeRecords.reduce((sum, h) => sum + (Number(h.transactionsCount) || 0), 0),
    totalTaxableAmount: activeRecords.reduce((sum, h) => sum + (Number(h.totalTaxableAmount) || 0), 0),
    totalTaxCollected: activeRecords.reduce((sum, h) => sum + (Number(h.totalTaxCollected) || 0), 0),
    taxRates: {
      rate5: activeRecords.filter(h => h.totalGST === 5).length,
      rate12: activeRecords.filter(h => h.totalGST === 12).length,
      rate18: activeRecords.filter(h => h.totalGST === 18).length,
      rate28: activeRecords.filter(h => h.totalGST === 28).length
    }
  };
}
