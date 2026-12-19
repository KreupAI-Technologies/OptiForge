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
      { id: 'r1', name: 'A', companyId: 'c-1', isActive: true, trigger: 'po_value_threshold', conditions: { amount: 100 }, actions: { recipients: ['a@x.test'] } },
      { id: 'r2', name: 'B', companyId: null, isActive: true, trigger: 'po_value_threshold', conditions: { amount: 100 }, actions: { recipients: ['b@x.test'] } },
    ];
    const ruleRepo: any = { find: async () => rules, save: jest.fn(async (r) => r) };
    const poRepo: any = { createQueryBuilder: () => qb };
    const sent: string[] = [];
    const email: any = { sendMail: async (to: string) => { sent.push(`${to}@${TenantContext.companyId()}`); return true; } };

    await new ProcurementAutomationEvaluatorService(ruleRepo, poRepo, email).evaluateRules();

    expect(seen).toEqual(['c-1']);
    expect(sent).toEqual(['a@x.test@c-1']);
    expect(ruleRepo.save).toHaveBeenCalledTimes(1);
  });
});
