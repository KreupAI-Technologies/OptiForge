import { apiClient } from './api/client';

// ============================================================================
// INTERFACES
// ============================================================================

export type BOMStatus = 'Draft' | 'Submitted' | 'Approved' | 'Active' | 'Obsolete' | 'Rejected';

export type BOMType = 'Manufacture' | 'Assembly' | 'Kit' | 'Disassembly' | 'Planning';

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
  itemType?: string;
  supplier?: string;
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
  /** Component lines; the list read gives only this count, not the lines. */
  componentCount: number;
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
  totalCost?: number;
  itemType?: string;
  leadTimeDays?: number;
  preferredVendorName?: string | null;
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

export interface BOMFilters {
  status?: BOMStatus;
  bomType?: BOMType;
  productId?: string;
  search?: string;
}

// ============================================================================
// SERVICE CLASS
// ============================================================================

/** An item from the item master, as the BOM dialogs pick it. */
export interface BomItemOption {
  id: string;
  itemCode: string;
  itemName: string;
  baseUOM?: string;
}

/** What the BOM screen's create dialog collects. */
export interface BomCreateDialogData {
  productId: string;
  productCode?: string;
  productName?: string;
  uom?: string;
  bomCode: string;
  version: string;
  revision: number;
  effectiveDateFrom: string;
  effectiveDateTo: string;
  notes: string;
}

/** What the BOM screen's edit dialog collects. */
export interface BomEditDialogData {
  version: string;
  revision: number;
  effectiveDateFrom: string;
  effectiveDateTo: string;
  status: 'draft' | 'active' | 'inactive' | 'obsolete';
  notes: string;
}

/** What the BOM screen's copy dialog collects. */
export interface BomCopyDialogData {
  targetProductId: string;
  targetProductCode?: string;
  targetProductName?: string;
  newBomCode: string;
  newVersion: string;
  copyNotes: boolean;
}

const versionNumber = (v: string) => Math.max(1, Math.floor(Number(v) || 1));

/** A BOM as GET /production/bom returns it. */
interface ApiBOM {
  id: string;
  bomCode: string;
  bomName: string;
  description?: string | null;
  itemId: string;
  itemCode: string;
  itemName: string;
  bomType: BOMType;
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
  componentCount?: number;
  items?: Array<{
    id: string;
    sequenceNumber?: number;
    itemId: string;
    itemCode: string;
    itemName: string;
    itemType?: string;
    preferredVendorName?: string | null;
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

export function mapApiBOM(b: ApiBOM): BOM {
  return {
    id: b.id,
    bomCode: b.bomCode,
    bomName: b.bomName,
    version: String(b.version ?? '1'),
    productId: b.itemId,
    productCode: b.itemCode,
    productName: b.itemName,
    bomType: b.bomType,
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
      itemType: o(i.itemType),
      supplier: o(i.preferredVendorName),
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
    componentCount: b.componentCount ?? b.items?.length ?? 0,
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

  /** Items from the item master for the BOM dialogs' product pickers. */
  async searchItems(search?: string): Promise<BomItemOption[]> {
    const params = new URLSearchParams({ limit: '200' });
    if (search) params.set('search', search);
    const response = await apiClient.get<BomItemOption[] | { data: BomItemOption[] }>(`/core/items?${params}`);
    const body = response.data as BomItemOption[] | { data: BomItemOption[] } | undefined;
    return Array.isArray(body) ? body : (body?.data ?? []);
  }

  /** Create from the BOM screen's dialog: a draft BOM for the picked item. */
  async createFromDialog(data: BomCreateDialogData): Promise<BOM> {
    if (!data.productCode || !data.productName) {
      throw new Error('Pick the product from the list');
    }
    const response = await apiClient.post<ApiBOM>('/production/bom', {
      bomCode: data.bomCode,
      bomName: `${data.productName} BOM`,
      itemId: data.productId,
      itemCode: data.productCode,
      itemName: data.productName,
      uom: data.uom || undefined,
      version: versionNumber(data.version),
      revision: String(data.revision ?? ''),
      effectiveFrom: data.effectiveDateFrom || undefined,
      effectiveTo: data.effectiveDateTo || undefined,
      notes: data.notes || undefined,
    });
    return mapApiBOM(response.data);
  }

  /**
   * Save the edit dialog. Making a BOM active goes through submit and approve,
   * so the dialog can only retire one (inactive/obsolete) directly.
   */
  async updateFromDialog(id: string, data: BomEditDialogData): Promise<BOM> {
    const status =
      data.status === 'inactive' ? 'Inactive' : data.status === 'obsolete' ? 'Obsolete' : undefined;
    const response = await apiClient.put<ApiBOM>(`/production/bom/${id}`, {
      version: versionNumber(data.version),
      revision: String(data.revision ?? ''),
      effectiveFrom: data.effectiveDateFrom || undefined,
      effectiveTo: data.effectiveDateTo || undefined,
      notes: data.notes,
      ...(status ? { status } : {}),
    });
    return mapApiBOM(response.data);
  }

  /** Copy a BOM (components and costs) as a new draft for the target item. */
  async copyFromDialog(sourceId: string, data: BomCopyDialogData): Promise<BOM> {
    const copied = await apiClient.post<ApiBOM>(`/production/bom/${sourceId}/copy`, {});
    const target = copied.data;
    const changes: Record<string, unknown> = {
      bomCode: data.newBomCode,
      version: versionNumber(data.newVersion),
    };
    if (data.targetProductId && data.targetProductId !== target.itemId) {
      changes.itemId = data.targetProductId;
      changes.itemCode = data.targetProductCode;
      changes.itemName = data.targetProductName;
      changes.bomName = `${data.targetProductName} BOM`;
    }
    if (!data.copyNotes) changes.notes = '';
    const response = await apiClient.put<ApiBOM>(`/production/bom/${target.id}`, changes);
    return mapApiBOM(response.data);
  }

  /**
   * Save the BOM builder: POST /production/bom/import creates the header and
   * its components in one go (item ids resolved from the item codes). Then
   * it is submitted when asked; approval is someone else's step.
   */
  async createWithComponents(
    payload: {
      /** Left out: the server numbers the BOM. */
      bomCode?: string;
      bomName: string;
      itemCode: string;
      itemName: string;
      bomType?: BOMType;
      uom?: string;
      quantity?: number;
      batchSize?: number;
      /** The version as typed, such as V1.1; the server counts versions itself. */
      versionLabel?: string;
      revision?: string;
      drawingNumber?: string;
      effectiveFrom?: string;
      leadTimeDays?: number;
      scrapPercentage?: number;
      description?: string;
      components: Array<{
        itemCode: string;
        itemName: string;
        description?: string;
        quantity: number;
        uom?: string;
        itemType?: string;
        scrapPercentage?: number;
        unitCost?: number;
        level?: number;
        sequenceNumber?: number;
        makeOrBuy?: string;
      }>;
    },
    submit: boolean,
  ): Promise<BOM> {
    const created = await apiClient.post<ApiBOM>('/production/bom/import', payload);
    const bom = mapApiBOM(created.data);
    return submit ? this.submitBOM(bom.id) : bom;
  }



  /** PUT /production/bom/:id with header fields (only drafts change). */
  async updateHeader(id: string, header: Record<string, unknown>): Promise<BOM> {
    const response = await apiClient.put<ApiBOM>(`/production/bom/${id}`, header);
    return mapApiBOM(response.data);
  }

  /** Replace a draft BOM's components; costs are rolled up again on the server. */
  async replaceComponents(
    id: string,
    components: Array<{
      itemCode: string;
      itemName: string;
      description?: string;
      quantity: number;
      uom?: string;
      itemType?: string;
      scrapPercentage?: number;
      unitCost?: number;
      level?: number;
      sequenceNumber?: number;
      makeOrBuy?: 'make' | 'buy';
    }>,
  ): Promise<BOM> {
    const response = await apiClient.put<ApiBOM>(`/production/bom/${id}/components`, { components });
    return mapApiBOM(response.data);
  }

  async submitBOM(id: string): Promise<BOM> {
    const response = await apiClient.post<ApiBOM>(`/production/bom/${id}/submit`, {});
    return mapApiBOM(response.data);
  }

  async approveBOM(id: string, comments?: string): Promise<BOM> {
    const response = await apiClient.post<BOM>(`/production/bom/${id}/approve`, { comments });
    return response.data;
  }

  async explodeBOM(id: string): Promise<ExplodedBOMItem[]> {
    const response = await apiClient.get<{ explodedItems?: ExplodedBOMItem[] }>(`/production/bom/${id}/explode`);
    return response.data?.explodedItems ?? [];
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
