import { lookup } from './lookup';

const Icon = () => null;
const config: Record<string, { label: string; color: string; icon: () => null }> = {
  paid: { label: 'Paid', color: 'bg-green-100 text-green-800', icon: Icon },
};

describe('lookup', () => {
  it('returns the entry it finds', () => {
    expect(lookup(config, 'paid')).toBe(config.paid);
  });

  it('answers an unknown value with a neutral entry of the same shape', () => {
    const got = lookup(config, 'part_paid');
    expect(got.label).toBe('Part paid');
    expect(got.color).not.toContain('green');
    expect(got.icon).toBe(Icon);
    expect(lookup(config, null).label).toBe('—');
  });

  it('works for maps of classes, labels and components', () => {
    expect(lookup({ a: 'bg-red-100 text-red-800' }, 'x')).toContain('gray');
    expect(lookup({ a: 'Alpha' }, 'beta_two')).toBe('Beta two');
    expect(lookup({ a: Icon }, 'x')).toBe(Icon);
  });
});
