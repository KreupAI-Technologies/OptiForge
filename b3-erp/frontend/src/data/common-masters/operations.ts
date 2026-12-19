export interface Operation {
  id: string;
  operationCode: string;
  operationName: string;
  operationType: 'cutting' | 'bending' | 'welding' | 'finishing' | 'assembly' | 'inspection' | 'packaging' | 'machining';
  category: 'manufacturing' | 'quality' | 'material_handling' | 'setup';
  description: string;

  // Workstation
  defaultWorkstation: string;
  alternativeWorkstations: string[];
  department: string;

  // Machine & Tools
  requiredMachine?: string;
  requiredMachineType?: string;
  requiredTools: string[];
  requiredSkill: 'basic' | 'intermediate' | 'advanced' | 'expert';

  // Manpower
  operatorsRequired: number;
  helpersRequired: number;

  // Time Standards
  setupTime: number; // in minutes
  cycleTime: number; // in minutes per unit
  teardownTime: number; // in minutes
  batchSetupTime?: number; // additional setup for batch

  // Capacity
  capacityPerHour: number;
  capacityPerShift: number;
  efficiencyFactor: number; // percentage

  // Costing
  costingMethod: 'time_based' | 'unit_based' | 'fixed';
  laborCostPerHour: number;
  machineRatePerHour: number;
  overheadRate: number; // percentage
  currency: string;

  // Quality Control
  requiresInspection: boolean;
  inspectionType?: 'incoming' | 'in_process' | 'final';
  inspectionFrequency?: 'every_unit' | 'sampling' | 'first_last';
  qualityCheckPoints?: string[];

  // Material Consumption
  materialWastagePercent: number;
  consumablesRequired: {
    item: string;
    quantityPerUnit: number;
    unit: string;
  }[];

  // Safety Requirements
  safetyGear: string[];
  safetyInstructions: string[];
  riskLevel: 'low' | 'medium' | 'high' | 'critical';

  // Sequencing
  precedingOperations: string[];
  succeedingOperations: string[];
  canRunParallel: boolean;

  // Performance Tracking
  avgActualCycleTime: number; // in minutes
  defectRate: number; // percentage
  utilizationRate: number; // percentage

  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}

export function getOperationStats(rows: Operation[]) {
  const totalCost = rows.reduce((sum, op) =>
    sum + (op.laborCostPerHour + op.machineRatePerHour), 0);
  const avgCycleTime = rows.reduce((sum, op) => sum + (Number(op.cycleTime) || 0), 0) / (rows.length || 1);
  const avgDefectRate = rows.reduce((sum, op) => sum + (Number(op.defectRate) || 0), 0) / (rows.length || 1);

  return {
    total: rows.length,
    active: rows.filter(op => op.isActive).length,
    manufacturing: rows.filter(op => op.category === 'manufacturing').length,
    quality: rows.filter(op => op.category === 'quality').length,
    highRisk: rows.filter(op => op.riskLevel === 'high' || op.riskLevel === 'critical').length,
    avgCycleTime: Math.round(avgCycleTime * 10) / 10,
    avgDefectRate: Math.round(avgDefectRate * 10) / 10,
    avgUtilization: Math.round(rows.reduce((sum, op) => sum + (Number(op.utilizationRate) || 0), 0) / (rows.length || 1))
  };
}
