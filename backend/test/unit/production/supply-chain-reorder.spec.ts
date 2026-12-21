import { BadRequestException } from '@nestjs/common';
import { SupplyChainRiskService } from '../../../src/modules/production/services/supply-chain-risk.service';

describe('SupplyChainRiskService.approveReorder', () => {
  const setup = () => {
    const risk: any = {
      id: 'r1',
      riskName: 'Port strike',
      affectedItems: [{ itemId: 'steel', itemName: 'Steel sheet', stockStatus: 'low' }],
      mitigationActions: [],
    };
    const repo = {
      findOne: jest.fn(async () => risk),
      save: jest.fn(async (r: any) => r),
    };
    const m = { getRepository: () => repo };
    const outer: any = { manager: { transaction: (fn: any) => fn(m) } };
    const planning: any = {
      createBulkRequisitions: jest.fn(async () => [{ id: 'pr1', prNumber: 'PR-202612-00001' }]),
    };
    return { risk, repo, planning, svc: new SupplyChainRiskService(outer, planning) };
  };

  it('raises one requisition under a row lock and records it on the risk', async () => {
    const { svc, risk, repo, planning } = setup();
    const res = await svc.approveReorder('r1', 'steel', { quantity: 12 });
    expect(res).toMatchObject({ created: true, requisitionNumber: 'PR-202612-00001' });
    expect(repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
    );
    expect(planning.createBulkRequisitions).toHaveBeenCalledTimes(1);
    expect(risk.mitigationActions).toEqual([
      expect.objectContaining({
        reorderItemId: 'steel',
        effectiveness: 'requisitioned',
        requisitionId: 'pr1',
      }),
    ]);

    // Approving again (double click, second user) raises nothing new.
    const again = await svc.approveReorder('r1', 'steel', { quantity: 12 });
    expect(again).toMatchObject({ created: false, requisitionNumber: 'PR-202612-00001' });
    expect(planning.createBulkRequisitions).toHaveBeenCalledTimes(1);
  });

  it('refuses a dismissed suggestion and a bad quantity', async () => {
    const { svc, risk } = setup();
    await expect(svc.approveReorder('r1', 'steel', { quantity: 0 })).rejects.toThrow(
      BadRequestException,
    );
    risk.mitigationActions.push({ reorderItemId: 'steel', effectiveness: 'dismissed' });
    await expect(svc.approveReorder('r1', 'steel', { quantity: 5 })).rejects.toThrow(/dismissed/);
  });

  it('routes the other mitigation writers through the same row lock', async () => {
    const { svc, risk, repo } = setup();
    await svc.approveReorder('r1', 'steel', { quantity: 12 });
    repo.findOne.mockClear();

    // Dismissing an already-approved item cannot overwrite the approval.
    await expect(
      svc.addMitigationAction('r1', {
        action: 'Dismissed',
        reorderItemId: 'steel',
        effectiveness: 'dismissed',
      }),
    ).rejects.toThrow(/already raised as PR-202612-00001/);
    expect(repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
    );

    await svc.addMitigationAction('r1', { action: 'Call supplier', status: 'pending' });
    expect(risk.mitigationActions).toHaveLength(2);

    await svc.updateMitigationStatus('r1', 1, 'completed');
    expect(risk.mitigationActions[1].status).toBe('completed');

    // An edit of the whole list keeps the requisition marker.
    await svc.update('r1', { mitigationActions: [] } as any);
    expect(risk.mitigationActions).toEqual([
      expect.objectContaining({ reorderItemId: 'steel', requisitionId: 'pr1' }),
    ]);
    expect(repo.findOne).toHaveBeenCalledTimes(4);
    for (const call of repo.findOne.mock.calls as any[]) {
      expect(call[0]).toMatchObject({ lock: { mode: 'pessimistic_write' } });
    }
  });
});
