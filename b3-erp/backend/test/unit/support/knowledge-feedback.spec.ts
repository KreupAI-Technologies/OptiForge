import { NotFoundException } from '@nestjs/common';
import { SupportGuideService } from '../../../src/modules/support/services/support-guide.service';
import { SupportTroubleshootingArticleService } from '../../../src/modules/support/services/support-troubleshooting-article.service';

function repo(row: any) {
  return {
    findOne: jest.fn(async () => (row ? { ...row } : null)),
    increment: jest.fn(async (_where: any, field: string, by: number) => {
      row[field] = (row[field] ?? 0) + by;
    }),
  };
}

describe('knowledge feedback counters', () => {
  it('counts a guide view and votes atomically', async () => {
    const row = { id: 'g1', views: 3, helpful: 1, notHelpful: 0 };
    const r = repo(row);
    const svc = new SupportGuideService(r as any);
    expect((await svc.recordView('g1')).views).toBe(4);
    expect((await svc.recordFeedback('g1', true)).helpful).toBe(2);
    expect((await svc.recordFeedback('g1', false)).notHelpful).toBe(1);
    expect(r.increment).toHaveBeenCalledWith({ id: 'g1' }, 'notHelpful', 1);
  });

  it('refuses feedback on an article that does not exist', async () => {
    const svc = new SupportTroubleshootingArticleService(repo(null) as any);
    await expect(svc.recordFeedback('missing', true)).rejects.toBeInstanceOf(NotFoundException);
  });
});
