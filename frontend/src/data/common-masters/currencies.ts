export interface Currency {
  id: string;
  code: string;
  name: string;
  symbol: string;
  symbolNative: string;
  decimalDigits: number;
  rounding: number;
  namePlural: string;
  isActive: boolean;
  isBaseCurrency: boolean;
  countries: string[];
  createdAt: string;
  updatedAt: string;
}
