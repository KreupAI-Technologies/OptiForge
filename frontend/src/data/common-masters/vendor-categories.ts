export interface VendorCategory {
  id: string;
  categoryCode: string;
  categoryName: string;
  description: string;

  // Payment & Credit
  defaultPaymentTerms: string;
  defaultDeliveryTerms?: string;
  creditPeriod: number;
  paymentDays?: number;
  advancePaymentPercentage?: number;
  advancePaymentRequired?: boolean;
  advancePercentage?: number;

  // Material Type
  materialType: 'raw_material' | 'components' | 'consumables' | 'services' | 'packaging' | 'tools' | 'others';
  vendorType?: string;
  isPreferred?: boolean;

  // Performance & Quality
  qualityRating: 'A' | 'B' | 'C';
  minOrderValue: number;
  leadTimeDays: number;
  onTimeDeliveryRate?: number;

  // Evaluation
  evaluationRequired: boolean;
  inspectionRequired: boolean;
  requiresQualityInspection?: boolean;
  certificationRequired: boolean;
  certifications?: string[];
  defectRate?: number;
  complianceScore?: number;

  // Usage & Performance
  vendorsCount: number;
  totalPurchases: number;
  avgOrderValue: number;
  averagePOValue?: number;
  outstandingAmount: number;
  pendingPayments?: number;

  isActive: boolean;
  createdBy: string;
  createdDate: string; currency?: string;
}

export function getVendorCategoryStats(rows: VendorCategory[]) {
  return {
    total: rows.length,
    active: rows.filter(v => v.isActive).length,
    totalVendors: rows.reduce((sum, v) => sum + (Number(v.vendorsCount) || 0), 0),
    totalPurchases: rows.reduce((sum, v) => sum + (Number(v.totalPurchases) || 0), 0),
    totalOutstanding: rows.reduce((sum, v) => sum + (Number(v.outstandingAmount) || 0), 0),
    totalPending: rows.reduce((sum, v) => sum + (Number(v.pendingPayments) || 0), 0),
    gradeA: rows.filter(v => v.qualityRating === 'A').length,
    requiresQC: rows.filter(v => v.inspectionRequired).length,
    avgQuality: rows.reduce((sum, v) => sum + (Number(v.defectRate) || 0), 0) / (rows.length || 1),
    avgOnTime: rows.reduce((sum, v) => sum + (Number(v.onTimeDeliveryRate) || 0), 0) / (rows.length || 1)
  };
}
