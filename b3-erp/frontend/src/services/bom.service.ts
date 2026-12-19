import { apiClient } from './api/client';

// ============================================================================
// INTERFACES
// ============================================================================

export type BOMStatus = 'Draft' | 'Submitted' | 'Approved' | 'Active' | 'Obsolete' | 'Rejected';

export type BOMType = 'Manufacturing' | 'Engineering' | 'Planning' | 'Sales';

export interface BOMComponent {
  id: string;
  lineNumber: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  quantity: number;
  uom: string;
  scrapPercentage: number;
  effectiveDate: string;
  expiryDate?: string;
  isPhantom: boolean;
  childBOMId?: string; // Reference to child BOM for sub-assemblies
  operationNumber?: number;
  position?: string;
  notes?: string;
  unitCost: number;
  totalCost: number;
}

export interface BOMOperation {
  id: string;
  operationNumber: number;
  operationName: string;
  workCenterId: string;
  workCenterName: string;
  setupTime: number; // minutes
  runTime: number; // minutes per unit
  description?: string;
  instructions?: string;
  laborCost: number;
  overheadCost: number;
  sequence: number;
}

export interface BOM {
  id: string;
  bomCode: string;
  bomName: string;
  version: string;
  productId: string;
  productCode: string;
  productName: string;
  bomType: BOMType;
  status: BOMStatus;
  effectiveDate: string;
  expiryDate?: string;
  baseQuantity: number;
  uom: string;
  description?: string;
  components: BOMComponent[];
  operations: BOMOperation[];
  totalMaterialCost: number;
  totalLaborCost: number;
  totalOverheadCost: number;
  totalCost: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalComments?: string;
}

export interface ExplodedBOMItem {
  level: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  parentItemCode?: string;
  quantity: number;
  extendedQuantity: number; // quantity * parent quantities
  uom: string;
  unitCost: number;
  extendedCost: number;
  isPhantom: boolean;
  leadTime: number;
  bomId?: string;
}

export interface CostRollupResult {
  bomId: string;
  bomCode: string;
  productCode: string;
  productName: string;
  totalMaterialCost: number;
  totalLaborCost: number;
  totalOverheadCost: number;
  totalCost: number;
  costBreakdown: {
    category: string;
    amount: number;
    percentage: number;
  }[];
  componentCosts: {
    itemCode: string;
    itemName: string;
    quantity: number;
    unitCost: number;
    extendedCost: number;
  }[];
  calculatedAt: string;
}

export interface CreateBOMDto {
  productId: string;
  bomType: BOMType;
  baseQuantity: number;
  description?: string;
  effectiveDate: string;
  expiryDate?: string;
  components: Omit<BOMComponent, 'id' | 'totalCost'>[];
  operations?: Omit<BOMOperation, 'id'>[];
}

export interface UpdateBOMDto extends Partial<CreateBOMDto> {
  status?: BOMStatus;
}

export interface BOMFilters {
  status?: BOMStatus;
  bomType?: BOMType;
  productId?: string;
  search?: string;
}

// ============================================================================
// SERVICE CLASS
// ============================================================================

/** A BOM as GET /production/bom returns it. */
interface ApiBOM {
  id: string;
  bomCode: string;
  bomName: string;
  description?: string | null;
  itemId: string;
  itemCode: string;
  itemName: string;
  bomType: string;
  status: string;
  version: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  quantity: number | string;
  uom: string;
  materialCost?: number | string;
  operationCost?: number | string;
  overheadCost?: number | string;
  totalCost?: number | string;
  submittedBy?: string | null;
  submittedAt?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  notes?: string | null;
  createdBy?: string | null;
  createdAt: string;
  updatedAt: string;
  items?: Array<{
    id: string;
    sequenceNumber?: number;
    itemId: string;
    itemCode: string;
    itemName: string;
    quantity: number | string;
    uom: string;
    scrapPercentage?: number | string;
    effectiveFrom?: string | null;
    effectiveTo?: string | null;
    supplyType?: string;
    notes?: string | null;
    unitCost?: number | string;
    totalCost?: number | string;
  }>;
}

const n = (v: unknown) => Number(v ?? 0) || 0;
const o = <T,>(v: T | null | undefined): T | undefined => (v == null ? undefined : v);

/** The API's Manufacture/Assembly/Kit/Disassembly types are all manufacturing BOMs here. */
const toBomType = (t: string): BOMType => (t === 'Planning' ? 'Planning' : 'Manufacturing');

export function mapApiBOM(b: ApiBOM): BOM {
  return {
    id: b.id,
    bomCode: b.bomCode,
    bomName: b.bomName,
    version: b.version,
    productId: b.itemId,
    productCode: b.itemCode,
    productName: b.itemName,
    bomType: toBomType(b.bomType),
    status: (b.status === 'Inactive' ? 'Obsolete' : b.status) as BOMStatus,
    effectiveDate: b.effectiveFrom ?? '',
    expiryDate: o(b.effectiveTo),
    baseQuantity: n(b.quantity),
    uom: b.uom,
    description: o(b.description),
    components: (b.items ?? []).map((i, idx) => ({
      id: i.id,
      lineNumber: i.sequenceNumber ?? idx + 1,
      itemId: i.itemId,
      itemCode: i.itemCode,
      itemName: i.itemName,
      quantity: n(i.quantity),
      uom: i.uom,
      scrapPercentage: n(i.scrapPercentage),
      effectiveDate: i.effectiveFrom ?? '',
      expiryDate: o(i.effectiveTo),
      isPhantom: i.supplyType === 'Phantom',
      notes: o(i.notes),
      unitCost: n(i.unitCost),
      totalCost: n(i.totalCost),
    })),
    operations: [],
    totalMaterialCost: n(b.materialCost),
    totalLaborCost: n(b.operationCost),
    totalOverheadCost: n(b.overheadCost),
    totalCost: n(b.totalCost),
    createdBy: b.createdBy ?? '',
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
    submittedBy: o(b.submittedBy),
    submittedAt: o(b.submittedAt),
    approvedBy: o(b.approvedBy),
    approvedAt: o(b.approvedAt),
  };
}

class BOMService {
  async getAllBOMs(filters?: BOMFilters): Promise<BOM[]> {
    const params = new URLSearchParams();
    if (filters) {
      Object.entries(filters).forEach(([key, value]) => {
        if (value) params.append(key, value);
      });
    }
    const qs = params.toString();
    const response = await apiClient.get<ApiBOM[]>(`/production/bom${qs ? `?${qs}` : ''}`);
    return (Array.isArray(response.data) ? response.data : []).map(mapApiBOM);
  }

  async getBOMById(id: string): Promise<BOM> {
    const response = await apiClient.get<ApiBOM>(`/production/bom/${id}`);
    return mapApiBOM(response.data);
  }

  async createBOM(data: CreateBOMDto): Promise<BOM> {
    const response = await apiClient.post<BOM>('/production/bom', data);
    return response.data;
  }

  async updateBOM(id: string, data: UpdateBOMDto): Promise<BOM> {
    const response = await apiClient.put<BOM>(`/production/bom/${id}`, data);
    return response.data;
  }

  async submitBOM(id: string): Promise<BOM> {
    const response = await apiClient.post<BOM>(`/production/bom/${id}/submit`, {});
    return response.data;
  }

  async approveBOM(id: string, comments?: string): Promise<BOM> {
    const response = await apiClient.post<BOM>(`/production/bom/${id}/approve`, { comments });
    return response.data;
  }

  async explodeBOM(id: string): Promise<ExplodedBOMItem[]> {
    const response = await apiClient.get<ExplodedBOMItem[]>(`/production/bom/${id}/explode`);
    return response.data;
  }

  async costRollup(id: string): Promise<CostRollupResult> {
    const response = await apiClient.post<CostRollupResult>(`/production/bom/${id}/cost-rollup`, {});
    return response.data;
  }

  async getBOMStatistics(): Promise<{
    total: number;
    byStatus: Record<BOMStatus, number>;
    byType: Record<BOMType, number>;
    averageCost: number;
  }> {
    const response = await apiClient.get<any>('/production/bom/statistics');
    return response.data;
  }
}

export const bomService = new BOMService();
