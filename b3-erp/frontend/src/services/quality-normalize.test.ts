import {
  capaCreateToApi,
  capaFromApi,
  inspectionCreateToApi,
  inspectionFromApi,
  ncrCreateToApi,
  ncrFromApi,
  rekey,
  capaStatusFromApi,
} from './quality-normalize';

describe('quality-normalize', () => {
  it('maps backend NCRs onto the page model', () => {
    const n = ncrFromApi<any>({ id: '1', status: 'in-progress', severity: 'major', source: 'production: Line 2', reportedBy: 'Asha' });
    expect(n).toMatchObject({ status: 'under_review', sourceType: 'production', discoveredByName: 'Asha', severity: 'major' });
    expect(ncrFromApi<any>({ status: 'root_cause' }).status).toBe('root_cause');
  });

  it('builds a backend NCR from the page form', () => {
    const body = ncrCreateToApi({ title: 'Crack', description: 'Seam', severity: 'critical', sourceType: 'inspection', discoveredByName: 'QA' });
    expect(body).toMatchObject({ title: 'Crack', severity: 'critical', source: 'inspection', reportedBy: 'QA' });
    expect(Object.keys(body).sort()).toEqual(['description', 'reportedBy', 'reportedDate', 'severity', 'source', 'title']);
  });

  it('maps CAPA statuses, types and the root cause text', () => {
    const c = capaFromApi<any>({ status: 'Pending Verification', capaType: 'Combined', priority: 'High', rootCauseAnalysis: 'Worn tool', targetDate: '2027-01-01', progressPercentage: 90 });
    expect(c).toMatchObject({ status: 'verification', type: 'both', priority: 'high', targetCompletionDate: '2027-01-01', overallProgress: 90 });
    expect(c.rootCauseAnalysis.rootCause).toBe('Worn tool');
    expect(capaStatusFromApi('Submitted')).toBe('pending_approval');
    expect(capaCreateToApi({ title: 'T', type: 'preventive', priority: 'critical', targetCompletionDate: '2027-02-03T00:00:00Z' })).toMatchObject({
      capaType: 'Preventive',
      priority: 'Critical',
      targetDate: '2027-02-03',
    });
  });

  it('maps inspections both ways', () => {
    const i = inspectionFromApi<any>({ status: 'Completed', inspectionType: 'In-Process', result: 'Failed', itemName: 'Sink', lotQuantity: 10, rejectedQuantity: 2, workOrderNumber: 'WO-9' });
    expect(i).toMatchObject({ status: 'pending_review', type: 'in_process', overallResult: 'fail', productName: 'Sink', totalQuantity: 10, failedQuantity: 2, workOrderId: 'WO-9' });
    const body = inspectionCreateToApi({ type: 'final', productName: 'Sink', productCode: 'SK-1', totalQuantity: 5, sampledQuantity: 2, scheduledDate: '2026-12-20', inspectorName: 'Ravi' });
    expect(body).toMatchObject({ inspectionType: 'Final', itemCode: 'SK-1', itemName: 'Sink', lotQuantity: 5, sampleSize: 2, scheduledDate: '2026-12-20', assignedToName: 'Ravi' });
    expect(body.inspectorName).toBeUndefined();
  });

  it('re-keys counts and merges keys that map together', () => {
    expect(rekey({ 'In Progress': 2, 'On Hold': 1 }, (k) => (k === 'On Hold' ? 'In Progress' : k))).toEqual({ 'In Progress': 3 });
  });
});
