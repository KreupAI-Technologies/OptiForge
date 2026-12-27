import { attainment } from '@/components/crm/PipelineForecast';
import { codeText } from '@/lib/readable';
import { customerForm, customerPayload } from './customer-record';
import { averageDays, inClosePeriod, opportunityRow } from './opportunity-stages';

describe('customer form', () => {
  it('saves the fields the lists show from the main contact and billing address', () => {
    expect(
      customerPayload({
        generalEmail: 'info@example.com',
        industrySector: 'Hotels',
        creditLimit: '5000',
        contacts: [{ firstName: 'Ravi', lastName: 'K' }, { firstName: 'Asha', lastName: 'Rao', isPrimary: true }],
        addresses: [{ city: 'Pune', state: 'Maharashtra' }],
      }),
    ).toMatchObject({
      email: 'info@example.com',
      industry: 'Hotels',
      creditLimit: 5000,
      contactPerson: 'Asha Rao',
      location: 'Pune, Maharashtra',
    });
  });

  it('keeps start values for empty columns', () => {
    expect(customerForm({ phone: '', city: 'x' }, { phone: null, city: 'Pune' })).toEqual({ phone: '', city: 'Pune' });
  });
});

describe('opportunity rows', () => {
  it('reads an opportunity from the server', () => {
    expect(opportunityRow({ id: 'o1', value: '10', source: 'trade_show', daysToClose: null })).toMatchObject({
      id: 'o1',
      value: 10,
      source: 'Trade show',
      daysToClose: null,
    });
  });

  it('filters by closing period', () => {
    const now = new Date(2026, 0, 15);
    expect(inClosePeriod('2025-12-20T12:00:00', 'lastMonth', now)).toBe(true);
    expect(inClosePeriod('2025-12-20T12:00:00', 'thisYear', now)).toBe(false);
    expect(inClosePeriod('', 'thisMonth', now)).toBe(false);
  });

  it('averages only the days that are known', () => {
    expect(averageDays([10, null, 20])).toBe(15);
    expect(averageDays([null])).toBeNull();
  });
});

it('shows a code as words', () => {
  expect(codeText('closed_won')).toBe('Closed won');
  expect(codeText('leadsTarget')).toBe('Leads target');
  expect(codeText(null)).toBe('');
});

it('has no attainment without a target', () => {
  expect(attainment({ closed: 40, committed: 10, target: 100 })).toBe(50);
  expect(attainment({ closed: 40, committed: 10, target: 0 })).toBeNull();
});
