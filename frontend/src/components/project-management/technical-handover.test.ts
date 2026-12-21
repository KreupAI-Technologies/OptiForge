import { briefingFromRow, briefingToRow, technicalDocuments } from './technical-handover';

describe('technical handover', () => {
  it('lists BOQs, latest assets and specs', () => {
    const docs = technicalDocuments(
      'p1',
      [{ id: 'b1', name: 'BOQ v1', status: 'approved', approvedAt: '2026-12-01T10:00:00Z' }],
      [
        { id: 'a1', fileName: 'plan.dwg', category: 'drawing', status: 'approved', version: 2, isLatest: true, uploadDate: '2026-12-02' },
        { id: 'a0', fileName: 'plan.dwg', category: 'drawing', status: 'approved', version: 1, isLatest: false },
        { id: 'a2', fileName: 'view.png', category: 'render', status: 'pending', version: 1, isLatest: true },
      ],
      null,
    );
    expect(docs.map((d) => [d.id, d.type, d.status])).toEqual([
      ['boq:b1', 'BOQ', 'Ready'],
      ['asset:a1', 'Drawing', 'Ready'],
      ['asset:a2', 'Render', 'Pending'],
      ['spec:shutters', 'Spec', 'Missing'],
    ]);
  });

  it('round-trips a briefing', () => {
    const b = briefingFromRow({ id: 'x', projectId: 'p1', briefingDate: '2026-12-20', briefingTime: '10:00', minutes: 'ok', attendees: ['PM'], status: 'Completed', attachments: [] });
    expect(b).toMatchObject({ id: 'x', date: '2026-12-20', isCompleted: true, attendees: ['PM'] });
    expect(briefingToRow(b)).toMatchObject({ briefingDate: '2026-12-20', minutes: 'ok', status: 'Completed', attachments: [] });
  });
});
