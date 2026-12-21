import { summarise } from '../../../src/modules/it-admin/services/notification-delivery';

describe('notification delivery summary', () => {
  it('folds grouped counts into type, priority and read figures', () => {
    const s = summarise([
      { type: 'rule', priority: 'info', isRead: true, count: 6 },
      { type: 'rule', priority: 'info', isRead: false, count: 2 },
      { type: 'security_alert', priority: 'urgent', isRead: false, count: 2 },
    ]);
    expect(s.total).toBe(10);
    expect(s.unread).toBe(4);
    expect(s.readRate).toBe(60);
    expect(s.byType).toEqual([
      { type: 'rule', count: 8, unread: 2 },
      { type: 'security_alert', count: 2, unread: 2 },
    ]);
    expect(s.byPriority).toEqual([
      { priority: 'info', count: 8 },
      { priority: 'urgent', count: 2 },
    ]);
  });

  it('has no read rate when nothing was sent', () => {
    expect(summarise([])).toEqual({
      total: 0,
      unread: 0,
      readRate: null,
      byType: [],
      byPriority: [],
    });
  });
});
