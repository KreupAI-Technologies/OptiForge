import {
  criteriaPayload,
  documentationPayload,
  punchListPayload,
  signingPayload,
  trainingPayload,
  warrantyPayload,
} from './acceptance-payload';

describe('customer acceptance payloads', () => {
  it('counts criteria and leaves empty lines out', () => {
    const saved = criteriaPayload([
      { criterion: 'Noise below 70 dB', status: 'Met' },
      { criterion: 'Manuals handed over', status: 'Not Met' },
      { criterion: 'Spare set', status: 'Waived' },
      { criterion: ' ', status: 'Not Met' },
    ]);
    expect(saved).toMatchObject({ totalCriteria: 3, criteriaMet: 1, criteriaPending: 1 });
    expect(saved.acceptanceCriteria).toHaveLength(3);
  });

  it('counts a rejected document as still to submit', () => {
    expect(
      documentationPayload([
        { documentName: 'Manual', status: 'Approved' },
        { documentName: 'Test report', status: 'Rejected' },
      ]),
    ).toMatchObject({ totalDocuments: 2, docsSubmitted: 1, docsPending: 1 });
  });

  it('adds punch items to the ones on the record', () => {
    expect(
      punchListPayload({ defectsList: ['Scratch'], punchListItems: 1, completedPunchItems: 0 }, [
        { item: 'Seal', status: 'Completed' },
        { item: '' },
      ]),
    ).toEqual({
      defectsList: ['Scratch', { item: 'Seal', status: 'Completed' }],
      punchListItems: 2,
      completedPunchItems: 1,
    });
  });

  it('keeps the other details when one dialog saves', () => {
    const trained = trainingPayload(null, { completed: true, trainees: '6' });
    expect(trained).toEqual({ trainingCompleted: true, details: { training: { trainees: '6' } } });
    const covered = warrantyPayload(trained.details, { warrantyPeriod: '12 months', amcCost: '5000', terms: 'Parts' });
    expect(covered).toEqual({
      warrantyPeriod: '12 months',
      details: { training: { trainees: '6' }, warranty: { amcCost: '5000', terms: 'Parts' } },
    });
    expect(signingPayload(covered.details, { signedBy: 'A', designation: 'Head', witnessDesignation: 'QA' })).toMatchObject({
      signedBy: 'A',
      signedByDesignation: 'Head',
      overallStatus: 'Accepted',
      details: { training: { trainees: '6' }, witnessDesignation: 'QA' },
    });
  });
});
