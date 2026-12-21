import { BadRequestException } from '@nestjs/common';
import {
  SupportAssetLifecycleService,
  nextDueDate,
} from '../../../src/modules/support/services/support-asset-lifecycle.service';

function repo(rows: any[]) {
  return {
    rows,
    findOne: jest.fn(async ({ where }: any) => rows.find((r) => r.id === where.id) ?? null),
    find: jest.fn(async () => []),
    count: jest.fn(async () => 0),
    save: jest.fn(async (r: any) => r),
    create: jest.fn((r: any) => ({ id: 'new', ...r })),
  };
}

describe('support asset lifecycle', () => {
  it('moves recurring due dates by their frequency', () => {
    expect(nextDueDate('2026-01-31', 'Monthly')).toBe('2026-02-28');
    expect(nextDueDate('2026-01-15', 'Quarterly')).toBe('2026-04-15');
    expect(nextDueDate('2026-01-15', 'Weekly')).toBe('2026-01-22');
    expect(nextDueDate('2026-01-15', 'One-time')).toBeNull();
  });

  it('starting maintenance puts the asset under maintenance and completing restores it', async () => {
    const asset = {
      id: 'a1',
      assetTag: 'HW-1',
      status: 'In Use',
      maintenance: { lastService: '', nextService: '', serviceCount: 2 },
    };
    const job = {
      id: 'm1',
      assetId: 'a1',
      status: 'Scheduled',
      frequency: 'One-time',
      dueDate: '2026-01-01',
      estimatedCost: 50,
    };
    const hw = repo([asset]);
    const mt = repo([job]);
    const svc = new SupportAssetLifecycleService(
      hw as any,
      repo([]) as any,
      mt as any,
      repo([]) as any,
    );

    await svc.startMaintenance('m1');
    expect(asset.status).toBe('Under Maintenance');
    const done = await svc.completeMaintenance('m1', { actualCost: 80 });
    expect(done.status).toBe('Completed');
    expect(done.actualCost).toBe(80);
    expect(asset.status).toBe('In Use');
    expect(asset.maintenance.serviceCount).toBe(3);
    await expect(svc.startMaintenance('m1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses more licences in use than owned', async () => {
    const svc = new SupportAssetLifecycleService(
      repo([]) as any,
      repo([{ id: 's1' }]) as any,
      repo([]) as any,
      repo([]) as any,
    );
    await expect(svc.setLicenses('s1', { total: 5, used: 6 })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const s = await svc.setLicenses('s1', { total: 10, used: 6 });
    expect(s.licenses).toEqual({ total: 10, used: 6, available: 4 });
  });
});
