import { ProcurementAutomationEvaluatorService } from '../../../src/modules/procurement/services/procurement-automation-evaluator.service';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

/** Each rule is evaluated as its own company; rules with no company never run. */
describe('ProcurementAutomationEvaluatorService tenancy', () => {
  it('totals orders inside the rule company and skips company-less rules', async () => {
    const seen: (string | undefined)[] = [];
    const qb: any = {
      select: () => qb,
      where: () => qb,
      getRawOne: async () => {
        seen.push(TenantContext.companyId());
        return { total: 500 };
      },
    };
    const rules = [
      {
        id: 'r1',
        name: 'A',
        companyId: 'c-1',
        isActive: true,
        trigger: 'po_value_threshold',
        conditions: { amount: 100 },
        actions: { recipients: ['a@x.test'] },
      },
      {
        id: 'r2',
        name: 'B',
        companyId: null,
        isActive: true,
        trigger: 'po_value_threshold',
        conditions: { amount: 100 },
        actions: { recipients: ['b@x.test'] },
      },
    ];
    const ruleRepo: any = { find: async () => rules, save: jest.fn(async (r) => r) };
    const poRepo: any = { createQueryBuilder: () => qb };
    const sent: string[] = [];
    const email: any = {
      sendMail: async (to: string) => {
        sent.push(`${to}@${TenantContext.companyId()}`);
        return true;
      },
    };

    const runRepo: any = { create: (x: any) => x, save: jest.fn(async (r) => r) };
    await new ProcurementAutomationEvaluatorService(
      ruleRepo,
      poRepo,
      runRepo,
      email,
    ).evaluateRules();

    expect(seen).toEqual(['c-1']);
    expect(sent).toEqual(['a@x.test@c-1']);
    expect(ruleRepo.save).toHaveBeenCalledTimes(1);
    expect(runRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ companyId: 'c-1', ruleId: 'r1', outcome: 'matched', notified: 1 }),
    );
  });
});

describe('ProcurementAutomationEvaluatorService run log', () => {
  const make = (total: number, rule: any, sendFails = false) => {
    const qb: any = {
      select: () => qb,
      where: () => qb,
      getRawOne: async () => ({ total }),
      getCount: async () => total,
    };
    const saved: any[] = [];
    const sent: string[] = [];
    const ruleRepo: any = {
      findOne: async ({ where }: any) =>
        where.id === rule.id && where.companyId === rule.companyId ? rule : null,
      save: async (r: any) => r,
    };
    const runRepo: any = { create: (x: any) => x, save: async (r: any) => saved.push(r) };
    const email: any = {
      sendMail: async (to: string) => {
        if (sendFails) throw new Error('smtp down');
        sent.push(to);
      },
    };
    const svc = new ProcurementAutomationEvaluatorService(
      ruleRepo,
      { createQueryBuilder: () => qb } as any,
      runRepo,
      email,
    );
    return { svc, saved, sent };
  };
  const asCo = <T>(fn: () => Promise<T>) => TenantContext.run({ companyId: 'c-1' } as any, fn);
  const rule = {
    id: 'r1',
    name: 'A',
    companyId: 'c-1',
    trigger: 'po_value_threshold',
    conditions: { amount: 100 },
    actions: { recipients: 'a@x.test' },
  };

  it('test evaluates without sending and logs the match', async () => {
    const { svc, saved, sent } = make(500, rule);
    const run = await asCo(() => svc.test('r1'));
    expect(run).toMatchObject({ mode: 'test', outcome: 'matched', notified: 0 });
    expect(run.summary).toMatch(/no alert sent/);
    expect(sent).toEqual([]);
    expect(saved).toHaveLength(1);
  });

  it('logs no_match with the measured value, skipped for unsupported triggers, failed on send errors', async () => {
    expect((await asCo(() => make(50, rule).svc.test('r1'))).outcome).toBe('no_match');
    const odd = { ...rule, trigger: 'price_spike' };
    expect((await asCo(() => make(50, odd).svc.test('r1'))).outcome).toBe('skipped');
    const failing = make(500, rule, true);
    await failing.svc.evaluateRules.call(
      Object.assign(failing.svc, {
        ruleRepo: { find: async () => [rule], save: async (r: any) => r },
      }),
    );
    expect(failing.saved[0]).toMatchObject({ outcome: 'failed', error: 'smtp down' });
  });

  it('another company cannot test the rule', async () => {
    const { svc } = make(500, rule);
    await expect(
      TenantContext.run({ companyId: 'c-2' } as any, () => svc.test('r1')),
    ).rejects.toThrow(/not found/);
  });
});
