import { freightVariance } from '../../../src/modules/logistics/services/freight-charge.service';

describe('freightVariance', () => {
  it('is 0 until the carrier bill is recorded', () => {
    expect(freightVariance(5000, 0)).toBe(0);
    expect(freightVariance(5000, null)).toBe(0);
  });
  it('is billed minus expected', () => {
    expect(freightVariance(5000, 5400.5)).toBe(400.5);
    expect(freightVariance('5000', '4800')).toBe(-200);
  });
});
