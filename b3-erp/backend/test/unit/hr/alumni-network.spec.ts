import { registerForEvent, toggleMember } from '../../../src/modules/hr/services/alumni-network';

describe('alumni network', () => {
  it('toggles a like', () => {
    expect(toggleMember(undefined, 'u1')).toEqual(['u1']);
    expect(toggleMember(['u1', 'u2'], 'u1')).toEqual(['u2']);
  });

  it('registers within capacity, once, for open events only', () => {
    expect(registerForEvent({ capacity: 2, registeredBy: ['a'] }, 'active', 'b')).toEqual({
      ok: true,
      registeredBy: ['a', 'b'],
    });
    expect(registerForEvent({ capacity: 1, registeredBy: ['a'] }, 'active', 'a')).toEqual({
      ok: true,
      registeredBy: ['a'],
    });
    expect(registerForEvent({ capacity: 1, registeredBy: ['a'] }, 'active', 'b')).toEqual({
      ok: false,
      reason: 'This event is full',
    });
    expect(registerForEvent({ status: 'completed' }, 'active', 'b')).toEqual({
      ok: false,
      reason: 'This event is completed',
    });
    expect(registerForEvent({}, 'active', 'b')).toEqual({ ok: true, registeredBy: ['b'] });
  });
});
