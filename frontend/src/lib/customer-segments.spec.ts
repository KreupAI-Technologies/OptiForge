import { autoSegment } from './customer-segments';

const buyer = (lifetimeValue: number, totalOrders: number, customerClassification: string) =>
  autoSegment({ lifetimeValue, totalOrders, customerClassification });

describe('autoSegment', () => {
  it('gives the strictest segment every condition of which is met', () => {
    expect(buyer(1_500_000, 60, 'A')).toBe('VIP');
    expect(buyer(1_500_000, 60, 'B')).toBe('Enterprise');
    expect(buyer(300_000, 20, 'C')).toBe('SMB');
  });

  it('leaves other customers alone', () => {
    expect(buyer(300_000, 5, 'B')).toBeNull();
    expect(buyer(200_000, 20, 'B')).toBeNull();
  });
});
