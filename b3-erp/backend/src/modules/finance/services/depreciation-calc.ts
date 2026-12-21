import { DepreciationMethod } from '../entities/fixed-asset.entity';

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface DepreciableAsset {
  acquisitionCost: number | string;
  salvageValue: number | string | null;
  accumulatedDepreciation: number | string | null;
  usefulLifeYears: number | string | null;
  usefulLifeMonths?: number | string | null;
  depreciationMethod: string | null;
  depreciationRate?: number | string | null;
}

/**
 * One month's depreciation of an asset: straight line = (cost - salvage) /
 * life in months; written-down value / double declining = book value x annual
 * rate / 12 (rate from the asset, else 1 or 2 / life in years). Never takes
 * the book value below salvage. 0 when nothing is left to depreciate.
 */
export function monthlyCharge(a: DepreciableAsset): number {
  const cost = Number(a.acquisitionCost) || 0;
  const salvage = Number(a.salvageValue) || 0;
  const accumulated = Number(a.accumulatedDepreciation) || 0;
  const base = cost - salvage;
  const remaining = r2(base - accumulated);
  if (base <= 0 || remaining <= 0.01) return 0;
  // usefulLifeYears is the asset's life; usefulLifeMonths is the same life in
  // months (the service stores years x 12; the column defaults to 12), so it
  // is only a fallback when no years are given.
  const lifeMonths =
    Number(a.usefulLifeYears) > 0
      ? Number(a.usefulLifeYears) * 12
      : Number(a.usefulLifeMonths) || 60;
  let monthly: number;
  switch (a.depreciationMethod) {
    case DepreciationMethod.WRITTEN_DOWN_VALUE:
    case DepreciationMethod.DOUBLE_DECLINING: {
      const rate = Number(a.depreciationRate)
        ? Number(a.depreciationRate) / 100
        : (a.depreciationMethod === DepreciationMethod.DOUBLE_DECLINING ? 2 : 1) /
          (lifeMonths / 12);
      monthly = ((cost - accumulated) * rate) / 12;
      break;
    }
    default:
      monthly = base / lifeMonths;
  }
  return r2(Math.max(0, Math.min(monthly, remaining)));
}

/**
 * Accumulated-depreciation account code in the standard chart for an asset
 * category (1521 buildings ... 1571 computers); null = use the
 * ACCUMULATED_DEPRECIATION posting account.
 */
export function accumulatedDepreciationCode(category: string | null | undefined): string | null {
  const c = (category ?? '').toLowerCase();
  if (/build|premis|factory shed/.test(c)) return '1521';
  if (/plant|machin|equipment - production|tool/.test(c)) return '1531';
  if (/furnit|fixture/.test(c)) return '1541';
  if (/vehicle|car|truck|forklift/.test(c)) return '1551';
  if (/computer|it |laptop|server|hardware/.test(c)) return '1571';
  if (/office/.test(c)) return '1561';
  return null;
}

/** Cost account of an asset category in the standard chart, or null when it has no specific one. */
export function fixedAssetCostCode(category: string | null | undefined): string | null {
  const c = (category ?? '').toLowerCase();
  if (/^land$|\bland\b/.test(c) && !/build/.test(c)) return '1511';
  const accumulated = accumulatedDepreciationCode(category);
  // In the standard chart each category's cost account sits just before its accumulated depreciation account.
  return accumulated ? String(Number(accumulated) - 1) : null;
}
