import 'reflect-metadata';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import { SupportController } from '../../../src/modules/support/support.controller';

/**
 * The Prisma-backed support routes (SLA, assets, licences, agents, automation,
 * canned responses, known errors) are not covered by the tenant query filter,
 * so the controller must use the signed-in user's company, never the one a
 * client sends in the query string or body.
 */
describe('SupportController tenancy', () => {
  const MINE = '00000000-0000-4000-8000-0000000000a1';
  const THEIRS = '00000000-0000-4000-8000-0000000000b2';
  const calls: Array<{ name: string; args: unknown[] }> = [];
  const svc = new Proxy(
    {},
    {
      get:
        (_t, name: string) =>
        (...args: unknown[]) =>
          calls.push({ name, args }),
    },
  ) as any;
  const ctl = new SupportController(svc, {} as any, {} as any);
  const signedIn = <T>(fn: () => T) =>
    TenantContext.run({ companyId: MINE, userId: 'u', username: 'u', isSystemAdmin: false }, fn);

  beforeEach(() => (calls.length = 0));

  it('ignores the companyId sent on reads', () => {
    signedIn(() => {
      ctl.getSLAPolicies(THEIRS);
      ctl.getSLAPolicy('p1', THEIRS);
      ctl.getSLABreaches(THEIRS);
      ctl.getAssets(THEIRS, undefined, undefined, undefined, 1, 20);
      ctl.getAsset('a1', THEIRS);
      ctl.getLicenses(THEIRS);
      ctl.getEscalationRules(THEIRS);
      ctl.getCannedResponses(THEIRS);
      ctl.getKnownErrors(THEIRS);
      ctl.getCategories(THEIRS);
      ctl.getAgents(THEIRS, THEIRS);
      ctl.getAgent('g1', THEIRS);
      ctl.getTeamPerformance(THEIRS);
    });
    expect(calls).toHaveLength(13);
    expect(JSON.stringify(calls)).not.toContain(THEIRS);
    expect(JSON.stringify(calls).split(MINE).length - 1).toBe(13);
  });

  it('forces the caller company on creates and updates', () => {
    signedIn(() => {
      ctl.createAsset({ companyId: THEIRS, name: 'Laptop' });
      ctl.createLicense({ name: 'Office' });
      ctl.createSLAPolicy({ companyId: THEIRS });
      ctl.createEscalationRule({ companyId: THEIRS });
      ctl.createCannedResponse({ companyId: THEIRS });
      ctl.createKnownError({ companyId: THEIRS });
      ctl.createCategory({ companyId: THEIRS });
      ctl.createAgent({ companyId: THEIRS });
      ctl.createMaintenanceRecord({ companyId: THEIRS });
      ctl.updateAsset('a1', { companyId: THEIRS, status: 'retired' });
      ctl.updateSLAPolicy('p1', { companyId: THEIRS, slaName: 'x' });
      ctl.updateAgentStatus('g1', { companyId: THEIRS, status: 'away' });
    });
    expect(calls).toHaveLength(12);
    expect(JSON.stringify(calls)).not.toContain(THEIRS);
    expect(calls[0].args[0]).toEqual({ companyId: MINE, name: 'Laptop' });
    expect(calls[1].args[0]).toEqual({ companyId: MINE, name: 'Office' });
    expect(calls[9].args).toEqual(['a1', MINE, { status: 'retired' }]);
  });
});
