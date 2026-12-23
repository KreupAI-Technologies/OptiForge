export interface City {
  id: string;
  code: string;
  name: string;
  pincode?: string;
  stateCode: string;
  stateName: string;
  countryCode: string;
  countryName: string;
  tier?: 'Tier 1' | 'Tier 2' | 'Tier 3';
  isMetro: boolean;
  isActive: boolean;
  population?: number;
  timezone?: string;
  createdAt: string;
  updatedAt: string;
}
