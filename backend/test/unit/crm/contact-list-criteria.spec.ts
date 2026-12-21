import {
  contactMatches,
  criteriaConditions,
  fillContactTemplate,
} from '../../../src/modules/crm/engines/contact-list-criteria';

describe('dynamic contact list criteria', () => {
  const contact = {
    firstName: 'Asha',
    status: 'vip',
    city: 'Pune',
    value: 5000,
    tags: ['kitchen'],
  };

  it('reads a plain field map, arrays meaning one of', () => {
    const c = criteriaConditions({ status: 'VIP', city: ['Mumbai', 'Pune'], empty: '' });
    expect(c).toEqual([
      { field: 'status', operator: 'equals', value: 'VIP' },
      { field: 'city', operator: 'in', value: 'Mumbai,Pune' },
    ]);
    expect(contactMatches(contact, c)).toBe(true);
    expect(contactMatches({ ...contact, city: 'Delhi' }, c)).toBe(false);
  });

  it('reads explicit conditions', () => {
    const c = criteriaConditions({
      conditions: [{ field: 'value', operator: 'greater_than', value: 1000 }, { bad: 1 }],
    });
    expect(c).toHaveLength(1);
    expect(contactMatches(contact, c)).toBe(true);
  });

  it('has no conditions for arrays or empty criteria', () => {
    expect(criteriaConditions(['status: vip'])).toEqual([]);
    expect(criteriaConditions(null)).toEqual([]);
  });

  it('fills placeholders', () => {
    expect(fillContactTemplate('Hi {{ firstName }} {{missing}}!', contact)).toBe('Hi Asha !');
  });
});
