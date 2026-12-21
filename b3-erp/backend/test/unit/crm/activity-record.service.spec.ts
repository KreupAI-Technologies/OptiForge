import { ActivityRecordService } from '../../../src/modules/crm/services/activity-record.service';
import { createMockRepository } from '../../utils/test-setup';

describe('ActivityRecordService', () => {
  let repo: ReturnType<typeof createMockRepository>;
  let likes: ReturnType<typeof createMockRepository>;
  let service: ActivityRecordService;

  beforeEach(() => {
    repo = createMockRepository();
    likes = createMockRepository();
    repo.save.mockImplementation(async (r: any) => r);
    service = new ActivityRecordService(repo as any, likes as any);
  });

  it('complete marks the activity completed and stamps completedAt once', async () => {
    repo.findOne.mockResolvedValue({ id: 'a1', status: 'todo', completedAt: null });
    const done = await service.complete('a1');
    expect(done.status).toBe('completed');
    expect(done.completedAt).toBeInstanceOf(Date);

    const earlier = new Date('2026-01-01T00:00:00Z');
    repo.findOne.mockResolvedValue({ id: 'a2', status: 'completed', completedAt: earlier });
    expect((await service.complete('a2')).completedAt).toBe(earlier);
  });

  it('findAll filters by the related record', async () => {
    repo.find.mockResolvedValue([]);
    await service.findAll({ relatedType: 'lead', relatedId: 'l1', type: 'call' });
    expect(repo.find).toHaveBeenCalledWith({
      where: { relatedType: 'lead', relatedId: 'l1', type: 'call' },
      order: { createdAt: 'DESC' },
    });
  });

  it('timelineFor maps activity records to lead timeline entries', async () => {
    const at = new Date('2026-03-01T10:00:00Z');
    repo.find.mockResolvedValue([
      {
        id: 'a1',
        type: 'call',
        subject: 'Intro call',
        description: null,
        assignedTo: 'Asha',
        durationMinutes: 15,
        outcome: 'positive',
        status: 'completed',
        completedAt: at,
        createdAt: at,
      },
    ]);
    const rows = await service.timelineFor('lead', 'l1');
    expect(repo.find).toHaveBeenCalledWith({
      where: { relatedType: 'lead', relatedId: 'l1' },
      order: { createdAt: 'DESC' },
    });
    expect(rows).toEqual([
      {
        id: 'a1',
        leadId: 'l1',
        type: 'call',
        title: 'Intro call',
        description: '',
        performedBy: 'Asha',
        timestamp: at.toISOString(),
        metadata: { duration: '15 min', outcome: 'positive', status: 'completed' },
      },
    ]);
  });
});
