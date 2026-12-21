import { BadRequestException } from '@nestjs/common';
import { ShopFloorControlService } from '../../../src/modules/production/services/shop-floor-control.service';
import { ShopFloorStatus } from '../../../src/modules/production/entities/shop-floor-control.entity';

function setup(entry: any) {
  const repo: any = {
    findOne: jest.fn(async () => entry),
    save: jest.fn(async (e: any) => e),
  };
  return { service: new ShopFloorControlService(repo), repo };
}

const base = () => ({
  id: 'e1',
  entryNumber: 'SFC-1',
  status: ShopFloorStatus.PENDING,
  startTime: null as any,
  completedQuantity: 10,
  standardTimeMinutes: 60,
  remarks: null as any,
});

describe('ShopFloorControlService transitions', () => {
  it('starts a pending entry and stamps the start time', async () => {
    const entry = base();
    const { service } = setup(entry);
    const out = await service.startOperation('e1');
    expect(out.status).toBe(ShopFloorStatus.IN_PROGRESS);
    expect(entry.startTime).toBeInstanceOf(Date);
  });

  it('pauses a running entry with a reason and resumes keeping the start time', async () => {
    const started = new Date('2026-01-01T08:00:00Z');
    const entry = { ...base(), status: ShopFloorStatus.IN_PROGRESS, startTime: started };
    const { service } = setup(entry);
    await service.pauseOperation('e1', 'Tool change');
    expect(entry.status).toBe(ShopFloorStatus.PAUSED);
    expect(entry.remarks).toContain('Tool change');
    await service.startOperation('e1');
    expect(entry.status).toBe(ShopFloorStatus.IN_PROGRESS);
    expect(entry.startTime).toBe(started);
  });

  it('refuses to pause an entry that is not running', async () => {
    const { service } = setup(base());
    await expect(service.pauseOperation('e1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses to start a running or completed entry', async () => {
    await expect(
      setup({ ...base(), status: ShopFloorStatus.IN_PROGRESS }).service.startOperation('e1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup({ ...base(), status: ShopFloorStatus.COMPLETED }).service.startOperation('e1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('completes with the given quantity, duration and efficiency', async () => {
    const entry: any = {
      ...base(),
      status: ShopFloorStatus.IN_PROGRESS,
      startTime: new Date(Date.now() - 120 * 60000),
    };
    const { service } = setup(entry);
    const out = await service.completeOperation('e1', 42);
    expect(out.status).toBe(ShopFloorStatus.COMPLETED);
    expect(entry.completedQuantity).toBe(42);
    expect(entry.durationMinutes).toBe(120);
    expect(entry.efficiencyPercentage).toBe(50);
  });

  it('keeps the recorded quantity when none is sent and rejects a second completion', async () => {
    const entry: any = { ...base(), status: ShopFloorStatus.PAUSED, startTime: new Date() };
    const { service } = setup(entry);
    await service.completeOperation('e1', undefined as any);
    expect(entry.completedQuantity).toBe(10);
    await expect(service.completeOperation('e1', 1)).rejects.toBeInstanceOf(BadRequestException);
  });
});
