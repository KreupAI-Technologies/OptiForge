import { ITILService } from '../../../src/modules/support/services/itil.service';

const service = () => {
  const create = jest.fn(async ({ data }) => data);
  const update = jest.fn(async ({ data }) => data);
  const table = {
    create,
    update,
    findMany: jest.fn(async () => []),
    findFirst: jest.fn(async () => null),
    findUnique: jest.fn(async () => ({ impact: 'low', urgency: 'low' })),
  };
  const prisma = {
    iTILIncident: table,
    iTILProblem: table,
    $queryRawUnsafe: jest.fn(async () => []),
    $queryRaw: jest.fn(async () => []),
    $executeRaw: jest.fn(async () => 0),
    $executeRawUnsafe: jest.fn(async () => 0),
  };
  return new ITILService(prisma as never);
};

jest.mock('../../../src/common/numbering', () => ({
  nextDocumentNumberPrisma: async () => 'X000001',
}));

const base = { title: 'Oven down', description: 'No heat', companyId: 'c1' };

describe('incidents and problems keep what the user chose', () => {
  it('stores the chosen priority of an incident', async () => {
    expect(await service().createIncident({ ...base, priority: 'P1' })).toMatchObject({
      priority: 'P1',
      status: 'new',
    });
    expect(await service().createIncident({ ...base, priority: 'critical' })).toMatchObject({
      priority: 'P0',
    });
  });

  it('works the priority out of impact and urgency when none is chosen', async () => {
    const created = await service().createIncident({
      ...base,
      impact: 'critical',
      urgency: 'medium',
    });
    expect(created).toMatchObject({ priority: 'P2' });
  });

  it('does not overwrite a chosen priority on update', async () => {
    const saved = await service().updateIncident('i1', { impact: 'low', priority: 'P1' });
    expect(saved).toMatchObject({ priority: 'P1' });
    expect(await service().updateIncident('i1', { impact: 'high' })).toMatchObject({
      priority: 'P3',
    });
  });

  it('stores root cause, workaround and assignee of a new problem', async () => {
    const fields = { rootCause: 'Relay', workaround: 'Restart', assignedTo: 'Amit' };
    expect(await service().createProblem({ ...base, ...fields, priority: 'high' })).toMatchObject({
      ...fields,
      priority: 'P1',
    });
  });
});
