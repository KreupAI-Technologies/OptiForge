export interface Machine {
  /** Capacity as it was typed, such as "180 parts a day". */
  capacityText?: string;
  details?: Record<string, any>;
  id: string;
  machineCode: string;
  machineName: string;
  machineType: 'cutting' | 'bending' | 'welding' | 'finishing' | 'assembly' | 'cnc' | 'laser' | 'press';
  category: 'production' | 'testing' | 'packaging' | 'material_handling';
  manufacturer: string;
  model: string;
  serialNumber: string;

  // Location
  location: string;
  workCenter: string;
  department: string;

  // Capacity
  capacity: {
    unit: string;
    perHour: number;
    perShift: number;
    perDay: number;
  };

  // Technical Specifications
  specifications: {
    powerRating: string;
    voltage: string;
    dimensions: string;
    weight: string;
    [key: string]: string;
  };

  // Operation details
  operatorRequired: number;
  skillLevel: 'basic' | 'intermediate' | 'advanced' | 'expert';
  setupTime: number; // in minutes
  cycleTime: number; // in minutes

  // Maintenance
  maintenance: {
    lastDate: string;
    nextDate: string;
    frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually';
    type: 'preventive' | 'breakdown' | 'calibration';
  };

  // Cost
  purchaseDate: string;
  purchaseCost: number;
  currency: string;
  depreciationRate: number; // percentage
  currentValue: number;

  // Performance
  oee: number; // Overall Equipment Effectiveness percentage
  availability: number; // percentage
  performance: number; // percentage
  quality: number; // percentage

  // Downtime tracking
  downtimeHours: number; // current month
  utilizationRate: number; // percentage

  // Safety
  safetyInstructions: string[];
  requiresSafetyTraining: boolean;
  lastSafetyInspection?: string;

  // Status
  operationalStatus: 'running' | 'idle' | 'maintenance' | 'breakdown' | 'retired';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  notes?: string;
}
