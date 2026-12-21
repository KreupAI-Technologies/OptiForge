import { DepreciationMethod } from '../../../src/modules/finance/entities/fixed-asset.entity';
import {
  accumulatedDepreciationCode,
  monthlyCharge,
} from '../../../src/modules/finance/services/depreciation-calc';

describe('depreciation arithmetic', () => {
  it('straight line over the life, capped at salvage', () => {
    const a = {
      acquisitionCost: 120000,
      salvageValue: 0,
      accumulatedDepreciation: 0,
      usefulLifeYears: 10,
      depreciationMethod: DepreciationMethod.STRAIGHT_LINE,
    };
    expect(monthlyCharge(a)).toBe(1000);
    expect(monthlyCharge({ ...a, accumulatedDepreciation: 119500 })).toBe(500);
    expect(monthlyCharge({ ...a, accumulatedDepreciation: 120000 })).toBe(0);
    expect(monthlyCharge({ ...a, usefulLifeYears: 0 })).toBe(2000); // 60-month default
    expect(monthlyCharge({ ...a, usefulLifeMonths: 120 } as any)).toBe(1000); // months = same life, not added
    expect(monthlyCharge({ ...a, usefulLifeYears: 0, usefulLifeMonths: 24 } as any)).toBe(5000);
  });

  it('written-down value on book value', () => {
    const a = {
      acquisitionCost: 100000,
      salvageValue: 5000,
      accumulatedDepreciation: 20000,
      usefulLifeYears: 5,
      depreciationMethod: DepreciationMethod.WRITTEN_DOWN_VALUE,
      depreciationRate: 15,
    };
    expect(monthlyCharge(a)).toBe(1000);
    expect(
      monthlyCharge({
        ...a,
        depreciationRate: 0,
        depreciationMethod: DepreciationMethod.DOUBLE_DECLINING,
      }),
    ).toBe(2666.67);
  });

  it('maps categories to accumulated depreciation accounts', () => {
    expect(accumulatedDepreciationCode('Plant & Machinery')).toBe('1531');
    expect(accumulatedDepreciationCode('Vehicles')).toBe('1551');
    expect(accumulatedDepreciationCode('Computer Hardware')).toBe('1571');
    expect(accumulatedDepreciationCode('Office Equipment')).toBe('1561');
    expect(accumulatedDepreciationCode('Land')).toBeNull();
  });
});

describe('fixedAssetCostCode', () => {
  it('maps a category to its cost account in the standard chart', () => {
    const {
      fixedAssetCostCode,
    } = require('../../../src/modules/finance/services/depreciation-calc');
    expect(fixedAssetCostCode('Plant and Machinery')).toBe('1530');
    expect(fixedAssetCostCode('Buildings')).toBe('1520');
    expect(fixedAssetCostCode('Vehicles')).toBe('1550');
    expect(fixedAssetCostCode('Computer Hardware')).toBe('1570');
    expect(fixedAssetCostCode('Land')).toBe('1511');
    expect(fixedAssetCostCode('Artwork')).toBeNull();
  });
});
