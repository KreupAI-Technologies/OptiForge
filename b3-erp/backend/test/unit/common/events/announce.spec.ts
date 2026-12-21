import { announceEvent } from '../../../../src/common/events/announce';
import { TenantContext } from '../../../../src/common/tenancy/tenant-context';

describe('announceEvent', () => {
  it('emits the typed event and the company envelope', () => {
    const calls: Array<[string, any]> = [];
    const emitter = {
      emit: (name: string, payload: any) => {
        calls.push([name, payload]);
        return true;
      },
    } as any;
    TenantContext.run({ companyId: 'c1', userId: 'u1', isSystemAdmin: false }, () =>
      announceEvent(emitter, 'invoice.created', { invoiceId: 'i1' }),
    );
    expect(calls.map((c) => c[0])).toEqual(['invoice.created', 'workflow.event']);
    expect(calls[0][1]).toMatchObject({ invoiceId: 'i1', userId: 'u1', tenantId: 'c1' });
    expect(calls[1][1]).toMatchObject({ type: 'invoice.created', companyId: 'c1' });
  });

  it('never throws into the caller', () => {
    const emitter = {
      emit: () => {
        throw new Error('listener broke');
      },
    } as any;
    expect(() => announceEvent(emitter, 'x.y', {}, 'c1')).not.toThrow();
    expect(() => announceEvent(undefined, 'x.y', {})).not.toThrow();
  });
});
