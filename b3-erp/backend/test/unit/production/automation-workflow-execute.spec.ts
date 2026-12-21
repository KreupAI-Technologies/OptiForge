import { BadRequestException, NotImplementedException } from '@nestjs/common';
import { AutomationWorkflowService } from '../../../src/modules/production/services/automation-workflow.service';

function service(row: any) {
  const repo = {
    findOne: jest.fn().mockResolvedValue(row),
    save: jest.fn(),
  };
  return { svc: new AutomationWorkflowService(repo as any), repo };
}

describe('AutomationWorkflowService.execute', () => {
  it('refuses to record a run when nothing can execute the steps', async () => {
    const row = {
      id: 'w1',
      workflowName: 'Shift report',
      status: 'active',
      executionCount: 0,
      steps: [{ action: 'send_report' }, { action: 'send_report' }],
    };
    const { svc, repo } = service(row);
    await expect(svc.execute('w1')).rejects.toThrow(NotImplementedException);
    await expect(svc.execute('w1')).rejects.toThrow('actions: send_report');
    expect(repo.save).not.toHaveBeenCalled();
    expect(row.executionCount).toBe(0);
  });

  it('still requires an active workflow', async () => {
    const { svc } = service({ id: 'w1', workflowName: 'x', status: 'paused', steps: [] });
    await expect(svc.execute('w1')).rejects.toThrow(BadRequestException);
  });
});
