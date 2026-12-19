import { ForbiddenException } from '@nestjs/common';
import { lastValueFrom, of, defer } from 'rxjs';
import { resolveTenant, TenantInterceptor, TenantContext } from '../../../../src/common/tenancy';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

describe('resolveTenant', () => {
  it('scopes an ordinary user to their own company and ignores the header', () => {
    expect(resolveTenant({ id: 'u1', companyId: A }, B)).toEqual({
      companyId: A,
      userId: 'u1',
      username: undefined,
      employeeId: null,
      isSystemAdmin: false,
    });
  });

  it('refuses an ordinary user with no company', () => {
    expect(() => resolveTenant({ id: 'u1' })).toThrow(ForbiddenException);
  });

  it('lets a system admin pick a company with the header', () => {
    expect(resolveTenant({ id: 'a', isSystemAdmin: true, companyId: A }, B).companyId).toBe(B);
    expect(resolveTenant({ id: 'a', isSystemAdmin: true }, [B]).companyId).toBe(B);
  });

  it('falls back to the admin own company, else unscoped', () => {
    expect(resolveTenant({ id: 'a', isSystemAdmin: true, companyId: A }).companyId).toBe(A);
    expect(resolveTenant({ id: 'a', isSystemAdmin: true }).companyId).toBeNull();
  });

  it('uses the company an admin picked in the app (cookie); a header wins', () => {
    const admin = { id: 'a', isSystemAdmin: true, companyId: A };
    expect(resolveTenant(admin, undefined, B).companyId).toBe(B);
    expect(resolveTenant(admin, A, B).companyId).toBe(A);
    expect(resolveTenant(admin, undefined, 'junk').companyId).toBe(A);
    expect(resolveTenant({ id: 'u', companyId: A }, undefined, B).companyId).toBe(A);
  });

  it('rejects a malformed header for admins', () => {
    expect(() => resolveTenant({ id: 'a', isSystemAdmin: true }, "x' OR 1=1")).toThrow(
      ForbiddenException,
    );
  });
});

describe('TenantInterceptor', () => {
  const interceptor = new TenantInterceptor();
  const ctx = (req: any): any => ({
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => req }),
  });
  const capture = () => ({ handle: () => defer(() => of(TenantContext.current())) });

  it('rewrites companyId the client sent in query, header and body', async () => {
    const req: any = {
      method: 'PUT',
      user: { id: 'u1', companyId: A },
      query: { companyId: B, status: 'open' },
      headers: { 'x-company-id': B },
      body: { companyId: B, name: 'x', lines: [{ companyId: B }] },
    };
    const seen = await lastValueFrom(interceptor.intercept(ctx(req), capture()));
    expect(req.query).toEqual({ companyId: A, status: 'open' });
    expect(req.headers['x-company-id']).toBe(A);
    expect(req.body.companyId).toBe(A);
    expect(seen).toMatchObject({ companyId: A, userId: 'u1', isSystemAdmin: false });
  });

  it('does not add companyId where the client sent none (DTO whitelists stay happy)', async () => {
    const req: any = {
      method: 'POST',
      user: { id: 'u1', companyId: A },
      query: {},
      headers: {},
      body: { name: 'x' },
    };
    await lastValueFrom(interceptor.intercept(ctx(req), capture()));
    expect(req.query).toEqual({});
    expect(req.body).toEqual({ name: 'x' });
    expect(req.headers['x-company-id']).toBe(A);
  });

  it('runs unauthenticated (public) requests without a tenant', async () => {
    const req: any = { method: 'POST', query: {}, headers: {}, body: {} };
    expect(await lastValueFrom(interceptor.intercept(ctx(req), capture()))).toBeUndefined();
  });

  it('passes non-HTTP contexts through', async () => {
    const result = await lastValueFrom(
      interceptor.intercept({ getType: () => 'rpc' } as any, { handle: () => of(1) }),
    );
    expect(result).toBe(1);
  });

  it('refuses a user with no company before the handler runs', () => {
    const handle = jest.fn();
    const req: any = { user: { id: 'u1' }, query: {}, headers: {} };
    expect(() => interceptor.intercept(ctx(req), { handle })).toThrow(ForbiddenException);
    expect(handle).not.toHaveBeenCalled();
  });
});
