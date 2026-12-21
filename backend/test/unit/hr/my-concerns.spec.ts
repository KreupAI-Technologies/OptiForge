import { TenantContext } from '../../../src/common/tenancy/tenant-context';
import {
  MyConcernsService,
  myGrievanceView,
} from '../../../src/modules/hr/self-service/my-concerns.service';

jest.mock('../../../src/common/numbering/document-sequence', () => ({
  nextDocumentNumber: jest.fn(async (_r: any, _c: string, o: any) => `${o.prefix}0001`),
}));

const me = {
  id: 'e1',
  firstName: 'Asha',
  lastName: 'Rao',
  fullName: 'Asha Rao',
  department: { name: 'Ops' },
};

function service() {
  const saved: any[] = [];
  const repo = () => ({
    create: (x: any) => x,
    save: jest.fn(async (x: any) => {
      saved.push(x);
      return { id: 'x1', ...x };
    }),
    find: jest.fn(async ({ where }: any) => [
      {
        id: 'g1',
        employeeId: where.employeeId,
        complainantDetails: 'secret',
        assignedTo: 'HR person',
        description: 'd',
        status: 'filed',
      },
    ]),
  });
  const self: any = { me: jest.fn(async () => me) };
  return { svc: new MyConcernsService(self, repo() as any, repo() as any), saved };
}

const asUser = <T>(fn: () => Promise<T>) =>
  TenantContext.run(
    { companyId: 'c1', userId: 'u1', username: 'asha', employeeId: 'e1', isSystemAdmin: false },
    fn,
  );

describe('employee grievances and POSH complaints', () => {
  it("files a grievance in the signed-in employee's name with an SLA date", async () => {
    const { svc, saved } = service();
    const g = await asUser(() =>
      svc.fileGrievance(
        {},
        { category: 'workplace', description: 'Night shift roster', priority: 'high' },
      ),
    );
    expect(saved[0]).toMatchObject({
      companyId: 'c1',
      employeeId: 'e1',
      employeeName: 'Asha Rao',
      department: 'Ops',
      caseNumber: expect.stringMatching(/^GRV-/),
      status: 'filed',
    });
    expect(g).not.toHaveProperty('description');
    expect(g.targetResolutionDate > g.filedDate).toBe(true);
  });

  it('hides the name on an anonymous grievance but keeps it for HR', async () => {
    const { svc, saved } = service();
    await asUser(() =>
      svc.fileGrievance(
        {},
        {
          category: 'manager',
          description: 'Shouting in meetings',
          priority: 'medium',
          isAnonymous: true,
        },
      ),
    );
    expect(saved[0]).toMatchObject({
      employeeName: 'Anonymous',
      complainantDetails: 'Asha Rao',
      department: null,
      confidential: true,
    });
  });

  it('files a POSH complaint as registered and refuses a future incident date', async () => {
    const { svc, saved } = service();
    await asUser(() =>
      svc.filePoshComplaint(
        {},
        { subject: 'Comments', description: 'Repeated remarks', incidentDate: '2026-01-05' },
      ),
    );
    expect(saved[0]).toMatchObject({
      complainantEmployeeId: 'e1',
      complainantName: 'Asha Rao',
      status: 'registered',
      complaintCode: expect.stringMatching(/^POSH-/),
    });
    await expect(
      asUser(() =>
        svc.filePoshComplaint(
          {},
          { subject: 'x', description: 'later than today', incidentDate: '2999-01-01' },
        ),
      ),
    ).rejects.toThrow(/future/);
  });

  it("lists only the employee's own cases, without HR notes", async () => {
    const { svc } = service();
    const out = await asUser(() => svc.list({}));
    expect(out.grievances[0]).not.toHaveProperty('complainantDetails');
    expect(out.grievances[0]).not.toHaveProperty('assignedTo');
    expect(Object.keys(myGrievanceView({ id: 'a' } as any))).not.toContain('description');
  });
});
