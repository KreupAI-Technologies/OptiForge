export interface Tool {
  id: string;
  toolCode: string;
  toolName: string;
  toolType: 'cutting' | 'measuring' | 'holding' | 'power' | 'hand' | 'jigs_fixtures' | 'safety';
  category: 'consumable' | 'durable' | 'precision_instrument';
  description: string;

  // Specifications
  specifications: {
    material?: string;
    size?: string;
    capacity?: string;
    accuracy?: string;
    [key: string]: string | undefined;
  };

  // Supplier Details
  manufacturer: string;
  supplier: string;
  partNumber?: string;

  // Usage
  compatibleMachines: string[];
  compatibleOperations: string[];
  applicableFor: string[];

  // Lifecycle
  lifeExpectancy: number; // in hours or units
  lifeUnit: 'hours' | 'cycles' | 'pieces' | 'months';
  currentUsage: number;
  remainingLife: number; // percentage

  // Inventory
  minimumStock: number;
  currentStock: number;
  reorderLevel: number;
  reorderQuantity: number;
  unitOfMeasure: string;
  storageLocation: string;

  // Costing
  unitCost: number;
  currency: string;
  depreciable: boolean;
  depreciationPeriod?: number; // in months

  // Maintenance
  requiresCalibration: boolean;
  calibrationFrequency?: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually';
  lastCalibrationDate?: string;
  nextCalibrationDate?: string;
  calibrationCertificate?: string;

  // Safety & Quality
  requiresTraining: boolean;
  safetyRating: 'standard' | 'caution' | 'hazardous';
  qualityCritical: boolean;

  // Tracking
  serialTracking: boolean;
  serialNumbers?: string[];
  assignedTo?: string;
  location: string;

  status: 'available' | 'in_use' | 'maintenance' | 'calibration' | 'retired';
  condition: 'excellent' | 'good' | 'fair' | 'poor';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export function getLowStockTools(rows: Tool[]): Tool[] {
  return rows.filter(tool => tool.currentStock <= tool.reorderLevel);
}

export function getToolsNeedingCalibration(rows: Tool[]): Tool[] {
  const today = new Date();
  return rows.filter(tool => {
    if (!tool.requiresCalibration || !tool.nextCalibrationDate) return false;
    const nextDate = new Date(tool.nextCalibrationDate);
    const daysUntil = Math.floor((nextDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return daysUntil <= 30;
  });
}

export function getToolStats(rows: Tool[]) {
  const totalValue = rows.reduce((sum, tool) => sum + (tool.unitCost * tool.currentStock), 0);
  const lowStock = getLowStockTools(rows).length;
  const needsCalibration = getToolsNeedingCalibration(rows).length;

  return {
    total: rows.length,
    available: rows.filter(t => t.status === 'available').length,
    inUse: rows.filter(t => t.status === 'in_use').length,
    maintenance: rows.filter(t => t.status === 'maintenance').length,
    lowStock,
    needsCalibration,
    totalValue: Math.round(totalValue),
    consumables: rows.filter(t => t.category === 'consumable').length,
    precisionInstruments: rows.filter(t => t.category === 'precision_instrument').length
  };
}
