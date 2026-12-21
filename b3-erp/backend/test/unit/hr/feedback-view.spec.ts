import {
  givenView,
  receivedView,
  requestView,
} from '../../../src/modules/hr/performance/feedback.service';

describe('feedback views', () => {
  const row = {
    id: 'f',
    createdAt: new Date('2026-12-01'),
    data: {
      fromName: 'Ravi',
      fromRole: 'Lead',
      toName: 'Asha',
      toEmployeeId: 'e2',
      type: 'praise',
      category: 'teamwork',
      message: 'Great handover',
      anonymous: true,
    },
  };

  it('hides an anonymous sender from the recipient but not from the sender', () => {
    expect(receivedView(row as any)).toMatchObject({
      fromName: null,
      fromRole: null,
      anonymous: true,
      message: 'Great handover',
    });
    expect(givenView(row as any)).toMatchObject({
      fromName: 'Ravi',
      toName: 'Asha',
      toEmployeeId: 'e2',
    });
  });

  it('reads legacy rows (employeeId, feedbackText, isAnonymous)', () => {
    const v = givenView({
      id: 'l',
      createdAt: new Date('2026-11-02'),
      data: { employee: 'Old', employeeId: 'e9', feedbackText: 'legacy', isAnonymous: false },
    } as any);
    expect(v).toMatchObject({
      toName: 'Old',
      toEmployeeId: 'e9',
      message: 'legacy',
      anonymous: false,
      date: '2026-11-02',
      type: 'praise',
    });
  });

  it('marks pending requests past their due date overdue', () => {
    const r = {
      id: 'r',
      status: 'pending',
      createdAt: new Date(),
      data: { requesterId: 'a', responderId: 'b', dueDate: '2026-12-01' },
    };
    expect(requestView(r as any, '2026-12-20').overdue).toBe(true);
    expect(requestView({ ...r, status: 'answered' } as any, '2026-12-20').overdue).toBe(false);
  });
});
