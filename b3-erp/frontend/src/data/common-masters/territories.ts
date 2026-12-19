export interface Territory {
  id: string;
  territoryCode: string;
  territoryName: string;
  territoryType: 'country' | 'region' | 'state' | 'zone' | 'city' | 'area';
  parentTerritoryId: string | null;
  parentTerritoryName: string | null;
  level: number;

  // Geographic Details
  country: string;
  state?: string;
  region?: string;
  zone?: string;

  // Coverage
  cities: string[];
  pincodes: string[];
  coverageArea: string; // in sq km

  // Sales Information
  salesManager: string;
  salesTeam: string[];
  totalCustomers: number;
  activeCustomers: number;

  // Performance Metrics
  currentMonthSales: number;
  currentYearSales: number;
  lastYearSales: number;
  salesTarget: number;
  targetAchievement: number; // percentage

  // Business Potential
  marketPotential: 'low' | 'medium' | 'high' | 'very_high';
  competitionLevel: 'low' | 'moderate' | 'high' | 'intense';
  growthRate: number; // YoY percentage

  // Logistics
  warehouseLocation?: string;
  distributionCenter?: string;
  avgDeliveryDays: number;
  transportCost: number; // per km

  // Contact
  regionalOffice?: string;
  officeAddress?: string;
  contactPerson?: string;
  contactPhone?: string;
  contactEmail?: string;

  // Settings
  currency: string;
  taxRegion: string;
  allowCreditSales: boolean;
  defaultPaymentTerms: string;

  isActive: boolean;
  createdBy: string;
  createdDate: string;
  modifiedBy: string;
  modifiedDate: string;
}

export function getChildTerritories(rows: Territory[], parentId: string): Territory[] {
  return rows.filter(t => t.parentTerritoryId === parentId);
}
