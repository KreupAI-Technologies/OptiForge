import { ContactRoleService } from '../../../src/modules/crm/services/contact-role.service';

const setup = () => {
  const role = { id: 'r1', name: 'Economic Buyer', companyId: 'c1' };
  const contacts = [
    { id: 'a', firstName: 'Asha', roles: [{ role: 'Economic Buyer', isPrimary: true }] },
    { id: 'b', firstName: 'Ravi', roles: null },
  ];
  const prisma = {
    crmContact: {
      findMany: jest.fn(async () => contacts),
      update: jest.fn(async ({ where, data }) =>
        Object.assign(contacts.find((c) => c.id === where.id)!, data),
      ),
    },
    crmOpportunity: { findMany: jest.fn(async () => []) },
  };
  const repo = {
    find: async () => [role],
    findOne: async () => role,
    save: async (row: unknown) => row,
  };
  return { service: new ContactRoleService(repo as never, prisma as never), prisma };
};

describe('contact roles', () => {
  it('lists the roles with a live count and opens one with its contacts', async () => {
    const { service } = setup();
    const [listed] = await service.findAll('c1');
    expect(listed).toMatchObject({ name: 'Economic Buyer', contactCount: 1 });
    expect(listed).not.toHaveProperty('contacts');
    expect((await service.findWithContacts('r1')).contacts).toMatchObject([{ id: 'a' }]);
  });

  it('renames the role on the contacts that have it', async () => {
    const { service, prisma } = setup();
    const saved = await service.update('r1', { name: 'Budget Holder' });
    expect(saved).toMatchObject({ name: 'Budget Holder', contactCount: 1 });
    expect(prisma.crmContact.update).toHaveBeenCalledTimes(1);
  });
});
