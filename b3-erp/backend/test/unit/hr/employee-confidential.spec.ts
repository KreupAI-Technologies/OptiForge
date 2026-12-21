import { lastValueFrom, of } from 'rxjs';
import {
  EmployeeConfidentialInterceptor,
  redactEmbeddedEmployees,
  redactEmployees,
} from '../../../src/modules/hr/access/employee-confidential.interceptor';

const row = (id: string, code: string) => ({
  id,
  employeeCode: code,
  fullName: id,
  basicSalary: 45000,
  accountNumber: '123',
  panNumber: 'ABCDE1234F',
  companyEmail: `${id}@x`,
});
const viewer = { permissions: ['HR_VIEW'], employeeId: 'EMP-2' };

function run(user: any, body: any, response: any, method = 'GET') {
  const req: any = { user, body, method };
  const ctx: any = { switchToHttp: () => ({ getRequest: () => req }) };
  return {
    req,
    out: lastValueFrom(
      new EmployeeConfidentialInterceptor().intercept(ctx, { handle: () => of(response) }),
    ),
  };
}

describe('employee confidential fields', () => {
  it('blanks pay, bank and ids for HR_VIEW holders but keeps directory fields', () => {
    const [a] = redactEmployees([row('e1', 'EMP-1')], viewer);
    expect(a).toMatchObject({
      fullName: 'e1',
      companyEmail: 'e1@x',
      basicSalary: null,
      accountNumber: null,
      panNumber: null,
    });
  });

  it("keeps the caller's own record (by id or code) and paged bodies", () => {
    const out = redactEmployees(
      { data: [row('e1', 'EMP-1'), row('e2', 'EMP-2')], total: 2 },
      viewer,
    );
    expect(out.total).toBe(2);
    expect(out.data[0].basicSalary).toBeNull();
    expect(out.data[1].basicSalary).toBe(45000);
    expect(
      redactEmployees(row('e9', 'EMP-9'), { permissions: [], employeeId: 'e9' }).basicSalary,
    ).toBe(45000);
  });

  it('passes everything through for HR officers and system admins', async () => {
    expect(
      ((await run({ permissions: ['HR_CONFIDENTIAL_VIEW'] }, {}, row('e1', 'EMP-1')).out) as any)
        .basicSalary,
    ).toBe(45000);
    expect(
      ((await run({ permissions: ['HR_*'] }, {}, row('e1', 'EMP-1')).out) as any).basicSalary,
    ).toBe(45000);
    expect(
      ((await run({ isSystemAdmin: true, permissions: [] }, {}, row('e1', 'EMP-1')).out) as any)
        .basicSalary,
    ).toBe(45000);
  });

  it('ignores confidential fields others send, so a redacted edit form cannot wipe them', async () => {
    const { req, out } = run(
      viewer,
      { firstName: 'A', basicSalary: null, accountNumber: '', newSalary: 99 },
      row('e1', 'EMP-1'),
      'PUT',
    );
    await out;
    expect(req.body).toEqual({ firstName: 'A' });
  });

  it('blanks employee rows joined into other records, but not look-alikes', () => {
    const emp = (id: string, code: string) => ({ ...row(id, code), joiningDate: '2024-01-01' });
    const body = [
      { id: 'a1', date: '2026-12-01', employee: emp('e1', 'EMP-1') },
      { id: 'a2', date: '2026-12-01', employee: emp('e2', 'EMP-2') },
      { id: 'd1', employeeCode: 'DRV-1', dateOfBirth: '1980-01-01' }, // a driver, not the HR master
    ];
    expect(redactEmbeddedEmployees(body, viewer)).toBe(1);
    expect(body[0].employee!.basicSalary).toBeNull();
    expect(body[0].employee!.fullName).toBe('e1');
    expect(body[1].employee!.basicSalary).toBe(45000);
    expect((body[2] as any).dateOfBirth).toBe('1980-01-01');
  });
});
