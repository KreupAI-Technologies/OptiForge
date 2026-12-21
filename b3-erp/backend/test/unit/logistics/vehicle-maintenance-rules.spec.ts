import { BadRequestException } from '@nestjs/common';
import {
  assertStatusChange,
  maintenanceCosts,
  maintenanceStatus,
} from '../../../src/modules/logistics/services/vehicle-maintenance-rules';

describe('vehicle maintenance rules', () => {
  it('normalises statuses and refuses unknown ones', () => {
    expect(maintenanceStatus('In Progress')).toBe('in_progress');
    expect(maintenanceStatus('in-progress')).toBe('in_progress');
    expect(maintenanceStatus(undefined)).toBe('scheduled');
    expect(maintenanceStatus('', 'completed')).toBe('completed');
    expect(() => maintenanceStatus('overdue')).toThrow(BadRequestException);
  });

  it('keeps completed and cancelled jobs final', () => {
    expect(() => assertStatusChange('scheduled', 'completed')).not.toThrow();
    expect(() => assertStatusChange('completed', 'completed')).not.toThrow();
    expect(() => assertStatusChange('completed', 'scheduled')).toThrow(BadRequestException);
    expect(() => assertStatusChange('cancelled', 'in_progress')).toThrow(BadRequestException);
  });

  it('prices parts from lines when there are any', () => {
    expect(
      maintenanceCosts({
        laborCost: '1500',
        partsCost: 999,
        partsReplaced: [
          { quantity: 2, cost: 450.5 },
          { quantity: 1, cost: 100 },
        ],
      }),
    ).toEqual({ laborCost: 1500, partsCost: 1001, totalCost: 2501 });
    expect(maintenanceCosts({ laborCost: 200, partsCost: '300' })).toEqual({
      laborCost: 200,
      partsCost: 300,
      totalCost: 500,
    });
    expect(maintenanceCosts({})).toEqual({ laborCost: 0, partsCost: 0, totalCost: 0 });
    expect(() => maintenanceCosts({ laborCost: -1 })).toThrow(BadRequestException);
  });
});
