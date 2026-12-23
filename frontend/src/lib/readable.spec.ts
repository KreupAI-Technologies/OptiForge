import { readable } from './readable';

describe('readable', () => {
  it('hides database ids and writes timestamps as dates', () => {
    expect(readable('b46a182d-e404-47d0-b2b4-464834d9d354')).toBe('');
    expect(readable('b46a182d-e404-47d0-b2b4-464834d9d354', '—')).toBe('—');
    expect(readable('2026-01-05T00:00:00.000Z')).toBe('05 Jan 2026');
    expect(readable('2026-01-05T14:30')).toBe('05 Jan 2026, 14:30');
  });

  it('leaves everything else as it is', () => {
    expect(readable('CUST-0042')).toBe('CUST-0042');
    expect(readable(12)).toBe('12');
    expect(readable(null)).toBe('');
  });
});
