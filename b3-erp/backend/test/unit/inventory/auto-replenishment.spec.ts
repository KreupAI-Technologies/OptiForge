import {
  isDue,
  matchesConfig,
  nextRunAfter,
  shouldSubmit,
  successRate,
} from '../../../src/modules/inventory/services/auto-replenishment';
import { AutoReplenishmentService } from '../../../src/modules/inventory/services/auto-replenishment.service';

describe('auto-replenishment rules', () => {
  const at = new Date('2026-12-20T08:00:00Z');

  it('schedules the next run', () => {
    expect(nextRunAfter('hourly', at).toISOString()).toBe('2026-12-20T09:00:00.000Z');
    expect(nextRunAfter('daily', at).toISOString()).toBe('2026-12-21T08:00:00.000Z');
    expect(nextRunAfter('weekly', at).toISOString()).toBe('2026-12-27T08:00:00.000Z');
    expect(nextRunAfter('realtime', at).toISOString()).toBe('2026-12-20T09:00:00.000Z');
  });

  it('is due when enabled and never run or past its next run', () => {
    expect(isDue({ enabled: true, nextRun: null }, at)).toBe(true);
    expect(isDue({ enabled: true, nextRun: '2026-12-20T07:59:00Z' }, at)).toBe(true);
    expect(isDue({ enabled: true, nextRun: '2026-12-20T10:00:00Z' }, at)).toBe(false);
    expect(isDue({ enabled: false, nextRun: null }, at)).toBe(false);
  });

  it('matches category and wildcard item patterns', () => {
    const item = { itemCode: 'RM-STEEL-01', itemName: 'Steel sheet 2mm', category: 'Raw Material' };
    expect(matchesConfig({}, item)).toBe(true);
    expect(matchesConfig({ category: 'raw material' }, item)).toBe(true);
    expect(matchesConfig({ category: 'Consumables' }, item)).toBe(false);
    expect(matchesConfig({ itemPattern: 'RM-*' }, item)).toBe(true);
    expect(matchesConfig({ itemPattern: 'FG-*, *sheet*' }, item)).toBe(true);
    expect(matchesConfig({ itemPattern: 'FG-*' }, item)).toBe(false);
    expect(matchesConfig({ itemPattern: 'RM-STEEL-0?' }, item)).toBe(true);
    expect(matchesConfig({ itemPattern: 'RM.STEEL*' }, item)).toBe(false);
  });

  it('submits only when auto approve is on and the value is within the cap', () => {
    expect(shouldSubmit({ autoApprove: false, maxOrderValue: 0 }, 10)).toBe(false);
    expect(shouldSubmit({ autoApprove: true, maxOrderValue: 0 }, 1e9)).toBe(true);
    expect(shouldSubmit({ autoApprove: true, maxOrderValue: '5000' }, 5000)).toBe(true);
    expect(shouldSubmit({ autoApprove: true, maxOrderValue: 5000 }, 5001)).toBe(false);
  });

  it('rates a run by items that ended on a requisition', () => {
    expect(successRate({ raised: 0, skipped: 0, failed: 0 })).toBe(100);
    expect(successRate({ raised: 2, skipped: 1, failed: 1 })).toBe(75);
  });
});

describe('AutoReplenishmentService run', () => {
  const suggestion = (itemId: string, itemCode: string, totalCost: number) => ({
    itemId,
    itemCode,
    itemName: itemCode,
    category: 'Raw Material',
    uom: 'NOS',
    suggestedQuantity: 10,
    totalCost,
    reason: 'Below reorder point',
  });

  function setup(config: any) {
    const reorder: any = {
      generateReorderSuggestions: jest.fn(async () => [
        suggestion('a', 'RM-A', 100),
        suggestion('b', 'RM-B', 9000),
        suggestion('c', 'RM-C', 50),
        suggestion('d', 'FG-D', 50),
      ]),
      raiseRequisition: jest.fn(async (id: string) => {
        if (id === 'c')
          return { prId: 'pc', prNumber: 'PR-C', created: false, quantity: 5, totalCost: 25 };
        return {
          prId: `p${id}`,
          prNumber: `PR-${id}`,
          created: true,
          quantity: 10,
          totalCost: id === 'b' ? 9000 : 100,
        };
      }),
    };
    const submit = jest.fn(async () => ({}));
    const configs: any = {
      findOne: jest.fn(async () => config),
      update: jest.fn(async () => ({})),
    };
    const runs: any = { create: jest.fn((x) => x), save: jest.fn(async (x) => x) };
    const moduleRef: any = { get: jest.fn(() => ({ submit })) };
    return {
      svc: new AutoReplenishmentService(configs, runs, reorder, moduleRef),
      configs,
      submit,
      reorder,
    };
  }

  it('raises, submits within the cap, skips items already on order and logs the run', async () => {
    const config = {
      id: 'cfg',
      companyId: 'co1',
      configName: 'Raw',
      itemPattern: 'RM-*',
      schedule: 'daily',
      autoApprove: true,
      maxOrderValue: 5000,
      totalRequests: 3,
      enabled: true,
    };
    const { svc, configs, submit, reorder } = setup(config);
    const run = await svc.runNow('cfg');
    expect(reorder.raiseRequisition).toHaveBeenCalledTimes(3);
    expect(submit).toHaveBeenCalledWith('pa');
    expect(submit).toHaveBeenCalledTimes(1);
    expect(run).toMatchObject({
      trigger: 'manual',
      raised: 2,
      submitted: 1,
      skipped: 1,
      failed: 0,
      companyId: 'co1',
    });
    expect(run.lines.find((l: any) => l.itemCode === 'RM-B')).toMatchObject({
      action: 'raised',
      reason: expect.stringContaining('left as draft'),
    });
    expect(run.lines.find((l: any) => l.itemCode === 'RM-C')).toMatchObject({
      action: 'skipped',
      prNumber: 'PR-C',
    });
    const patch = configs.update.mock.calls[0][1];
    expect(patch.totalRequests).toBe(5);
    expect(patch.nextRun).toBeInstanceOf(Date);
  });
});
