export interface ExchangeRate {
  id: string;
  fromCurrency: string;
  fromCurrencyCode: string;
  fromCurrencySymbol: string;
  toCurrency: string;
  toCurrencyCode: string;
  toCurrencySymbol: string;

  // Rate Information
  exchangeRate: number;
  inverseRate: number;

  // Effective Period
  effectiveFrom: string;
  effectiveTo: string | null;

  // Source & Update
  source: 'manual' | 'rbi' | 'forex_api' | 'bank' | 'system';
  lastUpdated: string;
  lastUpdatedBy: string;
  autoUpdate: boolean;
  updateFrequency?: 'realtime' | 'hourly' | 'daily' | 'weekly' | 'monthly';

  // Additional Information
  buyRate?: number;
  sellRate?: number;
  midRate?: number;
  spreadPercentage?: number;

  // Usage Statistics
  transactionsCount: number;
  totalAmountConverted: number;
  lastUsedDate: string;

  // Validation
  minRate?: number;
  maxRate?: number;
  tolerancePercentage?: number;

  isActive: boolean;
  isPrimary: boolean; // Primary rate for the currency pair
  createdBy: string;
  createdDate: string;
  modifiedBy: string;
  modifiedDate: string;
}

export function getExchangeRateStats(rows: ExchangeRate[]) {
  const activeRates = rows.filter(r => r.isActive);
  const primaryRates = rows.filter(r => r.isPrimary && r.isActive);

  return {
    total: rows.length,
    active: activeRates.length,
    primaryRates: primaryRates.length,
    autoUpdate: activeRates.filter(r => r.autoUpdate).length,
    manualUpdate: activeRates.filter(r => !r.autoUpdate).length,
    totalTransactions: rows.reduce((sum, r) => sum + (Number(r.transactionsCount) || 0), 0),
    totalAmountConverted: rows.reduce((sum, r) => sum + (Number(r.totalAmountConverted) || 0), 0),
    uniqueCurrencies: new Set([
      ...rows.map(r => r.fromCurrencyCode),
      ...rows.map(r => r.toCurrencyCode)
    ]).size,
    currencyPairs: new Set(
      rows.map(r => `${r.fromCurrencyCode}-${r.toCurrencyCode}`)
    ).size,
    lastUpdateTime: rows
      .filter(r => r.isActive)
      .reduce((latest, r) => {
        const rateTime = new Date(r.lastUpdated).getTime();
        return rateTime > latest ? rateTime : latest;
      }, 0)
  };
}
