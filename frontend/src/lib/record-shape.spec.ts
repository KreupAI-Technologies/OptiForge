import { fromRecord, toRecord, toRecordUpdate } from './record-shape';

const contract = {
  names: { value: 'contractValue', category: 'type' },
  bag: 'details',
  extras: ['paymentTerms', 'tags'],
};

describe('record shape', () => {
  it('sends the columns under their own names and the rest in the JSON column', () => {
    expect(toRecord(contract, { title: 'AMC', value: 500, category: 'support', paymentTerms: 'Net 30' })).toEqual({
      title: 'AMC',
      contractValue: 500,
      type: 'support',
      details: { paymentTerms: 'Net 30' },
    });
  });

  it('lets the column name win when a form sends both', () => {
    expect(toRecord(contract, { category: 'service', type: 'license' })).toEqual({ type: 'license' });
  });

  it('sends no JSON column when none of its fields changed', () => {
    expect(toRecord(contract, { status: 'active' })).toEqual({ status: 'active' });
  });

  it('reads back what it sent', () => {
    const saved = fromRecord(contract, { id: '1', contractValue: 500, type: 'support', details: { tags: ['a'] } });
    expect(saved).toMatchObject({ value: 500, category: 'support', tags: ['a'] });
  });

  it('keeps JSON fields the form does not show', async () => {
    const load = async () => ({ details: { paymentTerms: 'Net 30', tags: ['a'] } });
    expect(await toRecordUpdate(contract, { tags: ['b'] }, load)).toEqual({
      details: { paymentTerms: 'Net 30', tags: ['b'] },
    });
  });

  it('does not load the record when there is nothing to merge', async () => {
    const load = jest.fn();
    await toRecordUpdate(contract, { value: 1 }, load);
    expect(load).not.toHaveBeenCalled();
  });
});
