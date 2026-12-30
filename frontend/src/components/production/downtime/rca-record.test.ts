import { toInvestigation, toRcaBody, withActionStatus, withRootCause } from './rca-record';

describe('rca-record', () => {
  it('reads an analysis written as one text', () => {
    const view = toInvestigation({ id: 1, status: 'in_progress', rootCause: 'Worn seal', downtimeRecord: { machineName: 'Press 2', severity: 'high' }, teamMembers: [{ name: 'Asha' }, 'Ravi'] });
    expect(view).toMatchObject({ status: 'investigating', equipment: 'Press 2', severity: 'high', teamMembers: ['Asha', 'Ravi'] });
    expect(view.rootCauses).toEqual([expect.objectContaining({ cause: 'Worn seal', contribution: 100 })]);
  });

  it('sends a downtime record only by its id', () => {
    const form = { downtimeEventId: 'DT-1', investigationLead: '', teamMembers: [], problemStatement: 'Leak', targetCloseDate: '', estimatedCost: 5, priority: 'high' } as any;
    expect(toRcaBody(form)).toMatchObject({ downtimeRecordId: undefined, leadInvestigator: undefined, severity: 'high' });
    const id = '3f019d37-61b9-4218-8406-793dbceefbdc';
    expect(toRcaBody({ ...form, downtimeEventId: id }, { downtimeNumber: 'DT-1' })).toMatchObject({ downtimeRecordId: id, downtimeEvent: 'DT-1' });
  });

  it('adds a cause to the saved ones, named after the last why', () => {
    const body = withRootCause({ rootCauses: [{ id: 'a' }] }, { whyLevels: ['Leak', 'Old seal ', ' '], category: 'machine', contribution: 60 } as any);
    expect(body.rootCause).toBe('Old seal');
    expect(body.rootCauses).toEqual([{ id: 'a' }, expect.objectContaining({ cause: 'Old seal', whyLevels: ['Leak', 'Old seal'] })]);
  });

  it('changes the progress of one action only', () => {
    const record = { correctiveActions: [{ id: 'a', status: 'pending' }, { status: 'pending' }] };
    expect(withActionStatus(record, 'corrective', '1', { status: 'completed', attachments: [] } as any)).toEqual({
      correctiveActions: [{ id: 'a', status: 'pending' }, { status: 'completed' }],
    });
  });
});
