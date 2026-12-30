import { roleMembers } from '../../../src/modules/crm/engines/contact-role-members';

const contacts = [
  { id: 'a', firstName: 'Asha', lastName: 'Rao', roles: [{ role: 'Economic Buyer' }] },
  { id: 'b', firstName: 'Ravi', lastName: null, position: 'economic buyer' },
  { id: 'c', firstName: 'Mina', position: 'Chef', roles: null },
];

describe('contacts of a role', () => {
  it('finds them by the role they were given or their job title, with their deals', () => {
    const result = roleMembers('Economic Buyer', contacts, [
      { contactId: 'a', stage: 'closed_won', amount: '300' },
      { contactId: 'a', stage: 'proposal', amount: 100 },
      { contactId: 'b', stage: 'closed_lost', amount: 200 },
      { contactId: 'c', stage: 'closed_won', amount: 999 },
    ]);
    expect(result).toMatchObject({ contactCount: 2, dealCount: 3, avgDealSize: 200, winRate: 50 });
    expect(result.contacts[0]).toMatchObject({
      name: 'Asha Rao',
      openDeals: 1,
      wonDeals: 1,
      totalValue: 400,
    });
  });

  it('has no average or win rate without deals', () => {
    expect(roleMembers('Chef', contacts, [])).toMatchObject({
      contactCount: 1,
      avgDealSize: null,
      winRate: null,
    });
  });
});
